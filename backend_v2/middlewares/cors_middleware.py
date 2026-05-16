"""
CORS middleware for handling cross-origin requests
"""
from flask import request, make_response

def handle_preflight():
    """Handle CORS preflight requests"""
    if request.method == "OPTIONS":
        response = make_response()
        
        # Get the origin from the request
        origin = request.headers.get('Origin')
        
        # Define allowed origins from config
        from flask import current_app
        allowed_origins = current_app.config.get('FRONTEND_ORIGINS', [])
        if isinstance(allowed_origins, str):
            allowed_origins = [o.strip() for o in allowed_origins.split(',')]
        
        # Set CORS headers
        if origin in allowed_origins:
            response.headers.add("Access-Control-Allow-Origin", origin)
        elif allowed_origins:
            response.headers.add("Access-Control-Allow-Origin", allowed_origins[0])
        else:
            response.headers.add("Access-Control-Allow-Origin", "*")
            
        response.headers.add('Access-Control-Allow-Headers', "Authorization, Content-Type, Accept")
        response.headers.add('Access-Control-Allow-Methods', "GET, POST, PUT, DELETE, OPTIONS")
        response.headers.add('Access-Control-Allow-Credentials', "true")
        response.headers.add('Access-Control-Max-Age', "3600")
        
        return response


