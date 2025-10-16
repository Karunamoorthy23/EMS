"""
KRA (Key Result Areas) management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
import logging
import pandas as pd
from middlewares.permission_middleware import require_permission
from config.firestore_config import get_firestore_client, get_kras_collection
from datetime import datetime

logger = logging.getLogger(__name__)
kra_bp = Blueprint('kras', __name__)

@kra_bp.route('/kras', methods=['GET'])
@jwt_required()
@require_permission('kra-view')
def get_kras():
    """Get all KRAs"""
    try:
        kras_ref = get_kras_collection()
        
        # Get all documents
        docs = kras_ref.stream()
        
        kras = []
        for doc in docs:
            kra_data = doc.to_dict()
            kra_data['id'] = doc.id
            kras.append(kra_data)
        
        # Sort by title
        kras.sort(key=lambda x: x.get('kraTitle', ''))
        
        return jsonify(kras), 200
        
    except Exception as e:
        logger.error(f"Error fetching KRAs: {e}")
        return jsonify({'error': 'Failed to fetch KRAs'}), 500

@kra_bp.route('/kras', methods=['POST'])
@jwt_required()
@require_permission('kra-add')
def create_kra():
    """Create a new KRA"""
    try:
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['kraTitle', 'department', 'role', 'impact']
        for field in required_fields:
            if field not in data or not data[field]:
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Validate impact value
        if data['impact'] not in ['Low', 'Medium', 'High']:
            return jsonify({'error': 'Impact must be Low, Medium, or High'}), 400
        
        # Add timestamps
        data['createdAt'] = datetime.utcnow()
        data['updatedAt'] = datetime.utcnow()
        data['createdBy'] = get_jwt_identity()
        
        # Save to Firestore
        kras_ref = get_kras_collection()
        doc_ref = kras_ref.add(data)
        
        # Get the created document
        kra_id = doc_ref[1].id
        created_kra = data.copy()
        created_kra['id'] = kra_id
        
        return jsonify(created_kra), 201
        
    except Exception as e:
        logger.error(f"Error creating KRA: {e}")
        return jsonify({'error': 'Failed to create KRA'}), 500

@kra_bp.route('/kras/<kra_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-edit')
def update_kra(kra_id):
    """Update an existing KRA"""
    try:
        data = request.get_json()
        
        # Validate impact value if provided
        if 'impact' in data and data['impact'] not in ['Low', 'Medium', 'High']:
            return jsonify({'error': 'Impact must be Low, Medium, or High'}), 400
        
        # Add update timestamp
        data['updatedAt'] = datetime.utcnow()
        data['updatedBy'] = get_jwt_identity()
        
        # Update in Firestore
        kras_ref = get_kras_collection()
        doc_ref = kras_ref.document(kra_id)
        
        # Check if document exists
        if not doc_ref.get().exists:
            return jsonify({'error': 'KRA not found'}), 404
        
        # Update the document
        doc_ref.update(data)
        
        # Get the updated document
        updated_doc = doc_ref.get()
        updated_kra = updated_doc.to_dict()
        updated_kra['id'] = kra_id
        
        return jsonify(updated_kra), 200
        
    except Exception as e:
        logger.error(f"Error updating KRA: {e}")
        return jsonify({'error': 'Failed to update KRA'}), 500

@kra_bp.route('/kras/<kra_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-delete')
def delete_kra(kra_id):
    """Delete a KRA"""
    try:
        kras_ref = get_kras_collection()
        doc_ref = kras_ref.document(kra_id)
        
        # Check if document exists
        if not doc_ref.get().exists:
            return jsonify({'error': 'KRA not found'}), 404
        
        # Delete the document
        doc_ref.delete()
        
        return jsonify({'message': 'KRA deleted successfully'}), 200
        
    except Exception as e:
        logger.error(f"Error deleting KRA: {e}")
        return jsonify({'error': 'Failed to delete KRA'}), 500

@kra_bp.route('/kras/import', methods=['POST'])
@jwt_required()
@require_permission('kra-add')
def import_kras():
    """Import KRAs from Excel file with analysis support"""
    try:
        # Check if this is an analysis request
        analyze_only = request.args.get('analyze', 'false').lower() == 'true'
        
        # Check if file is present
        if 'file' not in request.files:
            return jsonify({
                'error': 'No file provided',
                'code': 'NO_FILE'
            }), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({
                'error': 'No file selected',
                'code': 'NO_FILE_SELECTED'
            }), 400
        
        # Check file extension
        if not file.filename.lower().endswith(('.xlsx', '.xls')):
            return jsonify({
                'error': 'Only Excel files (.xlsx, .xls) are supported',
                'code': 'INVALID_FILE_TYPE'
            }), 400
        
        logger.info(f'KRA import started for file: {file.filename} (analyze_only: {analyze_only})')
        
        # Read Excel file
        try:
            if file.filename.lower().endswith('.xls'):
                df = pd.read_excel(file, engine='xlrd')
            else:
                df = pd.read_excel(file, engine='openpyxl')
        except Exception as e:
            logger.error(f'Error reading Excel file: {str(e)}')
            return jsonify({
                'error': f'Error reading Excel file: {str(e)}',
                'code': 'FILE_READ_ERROR'
            }), 400
        
        if df.empty:
            return jsonify({
                'error': 'Excel file is empty',
                'code': 'EMPTY_FILE'
            }), 400
        
        # Process the data
        processed_data, validation_errors = process_kra_excel_data(df)
        
        if analyze_only:
            # Return analysis results
            return jsonify({
                'valid_count': len(processed_data),
                'errors': validation_errors,
                'message': f'Found {len(processed_data)} valid KRAs'
            }), 200
        else:
            # Import the data
            imported_count = 0
            for kra_data in processed_data:
                try:
                    # Add timestamps
                    kra_data['createdAt'] = datetime.utcnow()
                    kra_data['updatedAt'] = datetime.utcnow()
                    kra_data['createdBy'] = get_jwt_identity()
                    
                    # Save to Firestore
                    kras_ref = get_kras_collection()
                    kras_ref.add(kra_data)
                    imported_count += 1
                except Exception as e:
                    logger.error(f'Error importing KRA: {e}')
                    validation_errors.append(f'Failed to import KRA: {kra_data.get("kraTitle", "Unknown")}')
            
            return jsonify({
                'imported_count': imported_count,
                'errors': validation_errors,
                'message': f'Successfully imported {imported_count} KRAs'
            }), 200
            
    except Exception as e:
        logger.error(f"Error importing KRAs: {e}")
        return jsonify({'error': 'Failed to import KRAs'}), 500


def process_kra_excel_data(df):
    """Process Excel data for KRA import"""
    processed_data = []
    validation_errors = []
    
    # Required columns
    required_columns = ['KRA Title', 'Department', 'Role', 'Description']
    optional_columns = ['Impact', 'Expectations']
    
    # Check for required columns
    missing_columns = [col for col in required_columns if col not in df.columns]
    if missing_columns:
        validation_errors.append(f'Missing required columns: {", ".join(missing_columns)}')
        return processed_data, validation_errors
    
    # Process each row
    for index, row in df.iterrows():
        try:
            kra_data = {
                'kraTitle': str(row['KRA Title']).strip() if pd.notna(row['KRA Title']) else '',
                'department': str(row['Department']).strip() if pd.notna(row['Department']) else '',
                'role': str(row['Role']).strip() if pd.notna(row['Role']) else '',
                'description': str(row['Description']).strip() if pd.notna(row['Description']) else '',
                'impact': 'Low',  # Default value
                'expectations': []
            }
            
            # Validate required fields
            if not kra_data['kraTitle']:
                validation_errors.append(f'Row {index + 2}: KRA Title is required')
                continue
            if not kra_data['department']:
                validation_errors.append(f'Row {index + 2}: Department is required')
                continue
            if not kra_data['role']:
                validation_errors.append(f'Row {index + 2}: Role is required')
                continue
            if not kra_data['description']:
                validation_errors.append(f'Row {index + 2}: Description is required')
                continue
            
            # Handle optional fields
            if 'Impact' in df.columns and pd.notna(row['Impact']):
                impact = str(row['Impact']).strip().title()
                if impact in ['Low', 'Medium', 'High']:
                    kra_data['impact'] = impact
                else:
                    validation_errors.append(f'Row {index + 2}: Invalid impact value "{impact}". Must be Low, Medium, or High')
            
            if 'Expectations' in df.columns and pd.notna(row['Expectations']):
                expectations_str = str(row['Expectations']).strip()
                if expectations_str:
                    # Split by semicolon and clean up
                    expectations = [exp.strip() for exp in expectations_str.split(';') if exp.strip()]
                    kra_data['expectations'] = expectations
            
            processed_data.append(kra_data)
            
        except Exception as e:
            validation_errors.append(f'Row {index + 2}: Error processing data - {str(e)}')
            continue
    
    return processed_data, validation_errors
