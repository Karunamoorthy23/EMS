"""
AI Filter routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
import logging
import json
from datetime import date
from backend_v2.utils.logger import log_route_entry, log_route_success, log_route_error

today = date.today()
logger = logging.getLogger(__name__)
ai_bp = Blueprint('ai', __name__)

@ai_bp.route('/filter', methods=['POST'])
@jwt_required()
def ai_filter():
    """AI-powered data filtering using natural language queries"""
    try:
        log_route_entry('POST', 'AIFilter', **{'tableName': request.get_json().get('tableName') if request.get_json() else None})
        from backend_v2.services.ai_service import GeminiService
        from backend_v2.services.ai_utils import column_mapping, context_section_prompts, query_prompts, confirmation_msg_prompts, filterable_column_mapping
        
        data = request.get_json()
        if not data or 'query' not in data:
            log_route_error('POST', 'AIFilter', error_message='Query is required', error_code='MISSING_QUERY')
            return jsonify({'error': 'Query is required'}), 400
        
        query = data['query']
        history = data.get('history', [])
        table_name = data['tableName']
        
        # Initialize AI service
        ai_service = GeminiService(column_mapping.get(table_name), filterable_column_mapping.get(table_name))
        
        # Build conversation context from history - focus on last 6 messages for better context
        context = None
        if history:
            # Get last 6 messages for better context management
            recent_messages = history[-6:] if len(history) > 6 else history
            context = "\n".join([
                f"{'User' if msg.get('type') == 'user' else 'Assistant'}: {msg.get('content', '')}"
                for msg in recent_messages
            ])
            logger.info(f'AI Filter Context ({len(recent_messages)} messages): {context}')
        
        # Process the query with AI
        context_prompt = context_section_prompts.get(table_name).format(context=context)
        query_prompt = query_prompts.get(table_name).format(context_prompt = context_prompt,query = query, today=today)
        result = ai_service.process_query(query_prompt)
        
        if result['needs_clarification']:
            return jsonify({
                'clarification': result['clarification_question'],
                'filters': None,
                'message': None
            })
        
        # Check if this is a conversational response (no filters generated)
        if not result['filters'] or len(result['filters']) == 0:
            # This is a conversational response, not a filter request
            return jsonify({
                'filters': None,
                'message': result.get('clarification_question', 'I\'m here to help you filter employees. What would you like to find?'),
                'clarification': None
            })
        
        filters = json.dumps(result['filters'], indent=2)
        system_prompt = confirmation_msg_prompts.get(table_name).format(filters = filters)
        # Generate confirmation message for actual filter requests
        confirmation_message = ai_service.generate_confirmation_message(system_prompt, result['filters'])
        
        log_route_success('POST', 'AIFilter', table_name=table_name, filters_count=len(result['filters']) if result.get('filters') else 0)
        return jsonify({
            'filters': result['filters'],
            'message': confirmation_message,
            'clarification': None
        })
        
    except Exception as e:
        log_route_error('POST', 'AIFilter', error_message=str(e), exception=e)
        return jsonify({
            'error': 'Error processing AI filter request',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@ai_bp.route('/filter-apply', methods=['POST'])
@jwt_required()
def ai_filter_apply():
    """Apply AI filters and return filtered data - LLM generates SQL directly"""
    try:
        log_route_entry('POST', 'AIFilterApply', **{'tableName': request.get_json().get('tableName') if request.get_json() else None})
        from backend_v2.services.ai_service import GeminiService
        from backend_v2.services.ai_utils import primary_key_mapping, column_mapping, db_obj_mapping, filterable_column_mapping, join_query_tables, join_query_prompt
        
        data = request.get_json()
        if not data or 'filters' not in data:
            log_route_error('POST', 'AIFilterApply', error_message='Filters are required', error_code='MISSING_FILTERS')
            return jsonify({'error': 'Filters are required'}), 400
        
        filters = data['filters']
        
        # Ask LLM to generate SQL from the filters
        table_name = data['tableName']
        additionalFields = data.get('additionalFields', [])
        ai_service = GeminiService(column_mapping.get(table_name), filterable_column_mapping.get(table_name))
        query_text = ""
        if table_name in join_query_tables:
            prompt = join_query_prompt.get(table_name).format(filters = filters)
            query_text = ai_service.generate_join_sql_from_filters(prompt)
        else:
            sql_where_clause = ai_service.generate_sql_from_filters(filters)
            query_text = f"SELECT * FROM {table_name} WHERE {sql_where_clause}"
        print("::::::::::: QUERY :::::::::::::::")
        print(query_text)
        from backend_v2.models.models import db
        result = db.session.execute(db.text(query_text))
        db_obj = db_obj_mapping.get(table_name)
        list = []
        for row in result:
            data_dict = dict(row._mapping)
            data = db_obj.query.get(data_dict.get(primary_key_mapping.get(table_name, 'id')))
            if data:
                base_data = {c.name: getattr(data, c.name) for c in data.__table__.columns}
                for field in additionalFields:
                    base_data[field] = data_dict.get(field, "")
                list.append(base_data)
        
        log_route_success('POST', 'AIFilterApply', table_name=table_name, total_count=len(list))
        return jsonify({
            'data': list,
            'total': len(list),
            'message': f'Found {len(list)} {table_name} matching your criteria'
        })
        
    except Exception as e:
        log_route_error('POST', 'AIFilterApply', error_message=str(e), exception=e)
        return jsonify({
            'error': 'Error applying filters',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500