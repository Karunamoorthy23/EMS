"""
Google Cloud Storage utility functions for file operations
"""
import os
import uuid
from datetime import datetime
from google.cloud import storage
from google.cloud.exceptions import NotFound, GoogleCloudError
import logging

logger = logging.getLogger(__name__)

class GCSManager:
    """Google Cloud Storage manager for file operations"""
    
    def __init__(self):
        self.bucket_name = os.getenv('GCS_BUCKET_NAME', 'employee_management_bucket')
        self.project_id = os.getenv('GCS_PROJECT_ID', 'internal-automation-pocs')
        
        # Initialize the client using Application Default Credentials
        try:
            # This will automatically use:
            # 1. GOOGLE_APPLICATION_CREDENTIALS env var (if set)
            # 2. gcloud auth application-default login credentials
            # 3. Google Cloud metadata service (when running on GCP)
            # 4. Other standard credential sources
            self.client = storage.Client(project=self.project_id)
            self.bucket = self.client.bucket(self.bucket_name)
            logger.info(f"GCS client initialized successfully for bucket: {self.bucket_name}")
        except Exception as e:
            logger.error(f"Failed to initialize GCS client: {str(e)}")
            raise
    
    def upload_file(self, file, folder_path="uploads/certificates", custom_filename=None):
        """
        Upload a file to Google Cloud Storage
        
        Args:
            file: File object from Flask request
            folder_path: Path within the bucket (default: uploads/certificates)
            custom_filename: Custom filename (if None, generates UUID-based name)
        
        Returns:
            dict: Contains public_url, file_name, file_size, and file_extension
        """
        try:
            # Generate unique filename if not provided
            if custom_filename:
                filename = custom_filename
            else:
                file_extension = self._get_file_extension(file.filename)
                filename = f"{uuid.uuid4()}.{file_extension}"
            
            # Create the full path
            blob_path = f"{folder_path}/{filename}"
            blob = self.bucket.blob(blob_path)
            
            # Upload the file
            file.seek(0)  # Reset file pointer
            blob.upload_from_file(file, content_type=file.content_type)
            
            # Note: We don't call blob.make_public() here because:
            # 1. If uniform bucket-level access is enabled, individual object ACLs are not allowed
            # 2. Public access should be configured at the bucket level instead
            # 3. The bucket should be configured with public read access if needed
            
            # Get file size
            file_size = blob.size
            
            # Generate public URL
            public_url = f"https://storage.googleapis.com/{self.bucket_name}/{blob_path}"
            
            logger.info(f"File uploaded successfully to GCS: {public_url}")
            
            return {
                'public_url': public_url,
                'file_name': filename,
                'file_size': file_size,
                'file_extension': self._get_file_extension(filename),
                'blob_path': blob_path
            }
            
        except GoogleCloudError as e:
            logger.error(f"GCS error during upload: {str(e)}")
            raise Exception(f"Failed to upload file to Google Cloud Storage: {str(e)}")
        except Exception as e:
            logger.error(f"Unexpected error during upload: {str(e)}")
            raise Exception(f"Failed to upload file: {str(e)}")
    
    def delete_file(self, blob_path):
        """
        Delete a file from Google Cloud Storage
        
        Args:
            blob_path: Path to the file in the bucket
        
        Returns:
            bool: True if successful, False otherwise
        """
        try:
            blob = self.bucket.blob(blob_path)
            blob.delete()
            logger.info(f"File deleted successfully from GCS: {blob_path}")
            return True
        except NotFound:
            logger.warning(f"File not found in GCS: {blob_path}")
            return False
        except GoogleCloudError as e:
            logger.error(f"GCS error during deletion: {str(e)}")
            return False
        except Exception as e:
            logger.error(f"Unexpected error during deletion: {str(e)}")
            return False
    
    def get_file_info(self, blob_path):
        """
        Get file information from Google Cloud Storage
        
        Args:
            blob_path: Path to the file in the bucket
        
        Returns:
            dict: File information or None if not found
        """
        try:
            blob = self.bucket.blob(blob_path)
            if blob.exists():
                blob.reload()  # Fetch the latest metadata
                return {
                    'size': blob.size,
                    'content_type': blob.content_type,
                    'created': blob.time_created,
                    'updated': blob.updated,
                    'public_url': f"https://storage.googleapis.com/{self.bucket_name}/{blob_path}"
                }
            return None
        except Exception as e:
            logger.error(f"Error getting file info: {str(e)}")
            return None
    
    def download_file(self, blob_path):
        """
        Download a file from Google Cloud Storage
        
        Args:
            blob_path: Path to the file in the bucket
        
        Returns:
            bytes: File content or None if not found
        """
        try:
            blob = self.bucket.blob(blob_path)
            if blob.exists():
                return blob.download_as_bytes()
            return None
        except Exception as e:
            logger.error(f"Error downloading file: {str(e)}")
            return None
    
    def _get_file_extension(self, filename):
        """Get file extension from filename"""
        return filename.rsplit('.', 1)[1].lower() if '.' in filename else ''
    
    def generate_signed_url(self, blob_path, expiration_minutes=60):
        """
        Generate a signed URL for private access to a file
        
        Args:
            blob_path: Path to the file in the bucket
            expiration_minutes: URL expiration time in minutes
        
        Returns:
            str: Signed URL or None if error
        """
        try:
            blob = self.bucket.blob(blob_path)
            if blob.exists():
                from datetime import timedelta
                expiration = datetime.utcnow() + timedelta(minutes=expiration_minutes)
                return blob.generate_signed_url(expiration=expiration)
            return None
        except Exception as e:
            logger.error(f"Error generating signed URL: {str(e)}")
            return None

# Global instance
gcs_manager = GCSManager()
