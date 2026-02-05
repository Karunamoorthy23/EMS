"""
Encryption/Decryption utilities for sensitive data like permissions
Uses a simple XOR cipher with user email as key for frontend compatibility
"""
import os
import json
import base64
import hashlib
import logging

logger = logging.getLogger(__name__)

class CryptoManager:
    """Handles encryption and decryption of sensitive data using XOR cipher"""
    
    def __init__(self):
        self.secret_key = os.getenv('ENCRYPTION_SECRET', 'default-secret-key-change-in-production')
    
    def _get_key_from_email(self, email):
        """Generate a key from user email and secret"""
        # Combine email with secret key and hash it
        combined = f"{email}:{self.secret_key}"
        return hashlib.sha256(combined.encode()).digest()
    
    def _xor_encrypt_decrypt(self, data, key):
        """XOR encrypt/decrypt data with key"""
        result = bytearray()
        key_len = len(key)
        
        for i, byte in enumerate(data):
            result.append(byte ^ key[i % key_len])
        
        return bytes(result)
    
    def encrypt_data(self, data, user_email):
        """
        Encrypt data using XOR cipher with user email as key
        @param data: Data to encrypt (string, dict, list, etc.)
        @param user_email: User's email to use as encryption key
        @return: Base64 encoded encrypted string
        """
        try:
            # Convert data to JSON string if it's not already a string
            if isinstance(data, str):
                json_string = data
            else:
                json_string = json.dumps(data)
            
            # Get encryption key from user email
            key = self._get_key_from_email(user_email)
            
            # Encrypt the data
            encrypted_data = self._xor_encrypt_decrypt(json_string.encode(), key)
            
            # Return base64 encoded string for safe transport
            return base64.b64encode(encrypted_data).decode()
            
        except Exception as e:
            logger.error(f"Error encrypting data: {e}")
            raise ValueError(f"Failed to encrypt data: {str(e)}")
    
    def decrypt_data(self, encrypted_string, user_email):
        """
        Decrypt data using XOR cipher with user email as key
        @param encrypted_string: Base64 encoded encrypted string
        @param user_email: User's email to use as decryption key
        @return: Original data (dict, list, string, etc.)
        """
        try:
            # Decode from base64
            encrypted_data = base64.b64decode(encrypted_string.encode())
            
            # Get decryption key from user email
            key = self._get_key_from_email(user_email)
            
            # Decrypt the data
            decrypted_data = self._xor_encrypt_decrypt(encrypted_data, key)
            
            # Convert back to JSON if possible, otherwise return as string
            try:
                return json.loads(decrypted_data.decode())
            except json.JSONDecodeError:
                return decrypted_data.decode()
                
        except Exception as e:
            logger.error(f"Error decrypting data: {e}")
            raise ValueError(f"Failed to decrypt data: {str(e)}")
    
    def encrypt_permissions(self, permissions_list, user_email):
        """
        Encrypt a list of permissions
        @param permissions_list: List of permission strings
        @param user_email: User's email to use as encryption key
        @return: Base64 encoded encrypted permissions
        """
        if not isinstance(permissions_list, list):
            raise ValueError("Permissions must be a list")
        
        return self.encrypt_data(permissions_list, user_email)
    
    def decrypt_permissions(self, encrypted_permissions, user_email):
        """
        Decrypt permissions list
        @param encrypted_permissions: Base64 encoded encrypted permissions
        @param user_email: User's email to use as decryption key
        @return: List of permission strings
        """
        decrypted_data = self.decrypt_data(encrypted_permissions, user_email)
        
        if not isinstance(decrypted_data, list):
            raise ValueError("Decrypted data is not a list of permissions")
        
        return decrypted_data

# Global instance
crypto_manager = CryptoManager()

# Convenience functions
def encrypt_permissions(permissions_list, user_email):
    """Encrypt permissions list"""
    return crypto_manager.encrypt_permissions(permissions_list, user_email)

def decrypt_permissions(encrypted_permissions, user_email):
    """Decrypt permissions list"""
    return crypto_manager.decrypt_permissions(encrypted_permissions, user_email)

def encrypt_data(data, user_email):
    """Encrypt any data"""
    return crypto_manager.encrypt_data(data, user_email)

def decrypt_data(encrypted_string, user_email):
    """Decrypt any data"""
    return crypto_manager.decrypt_data(encrypted_string, user_email)
