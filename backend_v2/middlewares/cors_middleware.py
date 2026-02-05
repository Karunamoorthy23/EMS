"""
CORS middleware for handling cross-origin requests
"""
from flask import request, make_response
import os

def handle_preflight():
    """Handle CORS preflight requests"""
    if request.method == "OPTIONS":
        response = make_response()
        
        # Get the origin from the request
        origin = request.headers.get('Origin')
        
        # Define allowed origins
        allowed_origins = [
            'http://localhost:3000',
            'http://localhost:5173',
            'https://employee-app-475124303668.us-central1.run.app',
            'https://employee-fe-prod-475124303668.us-central1.run.app',
            'https://iapps.squareshift.co',
            'https://t-iapps.squareshift.co'
        ]
        
        # Set CORS headers
        if origin in allowed_origins:
            response.headers.add("Access-Control-Allow-Origin", origin)
        else:
            response.headers.add("Access-Control-Allow-Origin", "https://employee-app-475124303668.us-central1.run.app")
            
        response.headers.add('Access-Control-Allow-Headers', "Authorization, Content-Type, Accept")
        response.headers.add('Access-Control-Allow-Methods', "GET, POST, PUT, DELETE, OPTIONS")
        response.headers.add('Access-Control-Allow-Credentials', "true")
        response.headers.add('Access-Control-Max-Age', "3600")
        
        return response


