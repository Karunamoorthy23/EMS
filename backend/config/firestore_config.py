"""
Firestore configuration for KRA management
"""
import os
from google.cloud import firestore

# Firestore configuration
FIRESTORE_PROJECT_ID = "internal-automation-pocs"
FIRESTORE_DATABASE_NAME = "employee-app-fs"

def get_firestore_client():
    """
    Get Firestore client using Application Default Credentials (ADC)
    This will work in Google Cloud environments where ADC is available
    """
    try:
        # Set environment variables for Firestore
        os.environ['GOOGLE_CLOUD_PROJECT'] = FIRESTORE_PROJECT_ID
        
        # Initialize Firestore client with specific database
        # ADC will be used automatically in Google Cloud environments
        client = firestore.Client(database=FIRESTORE_DATABASE_NAME)
        
        return client
    except Exception as e:
        print(f"Error initializing Firestore client: {e}")
        raise

def get_kras_collection():
    """
    Get reference to the KRAs collection
    """
    client = get_firestore_client()
    return client.collection('kras')
