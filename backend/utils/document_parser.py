"""
Document parser utility for extracting text content from various file formats
Supports: DOCX, PDF, TXT, MD, JSON, CSV, etc.

Why we save files AND extract contents:
1. Original files preserve formatting, images, tables, and complex layouts
2. Contents extraction is for AI analysis - text-only, may lose formatting
3. Users may need to download/view the original file
4. Backup/reference - if parsing fails, original is available
5. Different file formats may need different parsing strategies in future
"""
import os
import json
import logging
from typing import List, Dict, Any

logger = logging.getLogger(__name__)


def parse_document(file_path: str) -> List[Dict[str, Any]]:
    """
    Parse a document file and extract its contents.
    Returns a list of dicts with 'filename' and 'content' keys.
    
    Args:
        file_path: Absolute path to the file to parse
        
    Returns:
        List of dicts: [{'filename': 'filename.docx', 'content': 'extracted text', 'metadata': {...}}]
    """
    if not os.path.exists(file_path):
        logger.error(f"File not found: {file_path}")
        return []
    
    filename = os.path.basename(file_path)
    file_ext = os.path.splitext(filename)[1].lower()
    
    try:
        content = ""
        
        if file_ext == '.docx':
            content = _parse_docx(file_path)
        elif file_ext == '.pdf':
            content = _parse_pdf(file_path)
        elif file_ext in ['.txt', '.md', '.json', '.yml', '.yaml', '.csv']:
            content = _parse_text_file(file_path)
        elif file_ext in ['.xls', '.xlsx']:
            content = _parse_excel(file_path)
        elif file_ext == '.zip':
            content = _parse_zip(file_path)
        else:
            logger.warning(f"Unsupported file type: {file_ext}")
            # Try to read as text as fallback
            content = _parse_text_file(file_path)
        
        if not content:
            logger.warning(f"No content extracted from {filename}")
            return [{
                'filename': filename,
                'content': '',
                'metadata': {'file_type': file_ext, 'status': 'empty'}
            }]
        
        return [{
            'filename': filename,
            'content': content,
            'metadata': {
                'file_type': file_ext,
                'file_size': os.path.getsize(file_path),
                'status': 'parsed'
            }
        }]
        
    except Exception as e:
        logger.error(f"Error parsing document {filename}: {str(e)}")
        return [{
            'filename': filename,
            'content': f'Error parsing file: {str(e)}',
            'metadata': {'file_type': file_ext, 'status': 'error', 'error': str(e)}
        }]


def _parse_docx(file_path: str) -> str:
    """Parse DOCX file using python-docx"""
    try:
        try:
            from docx import Document
            doc = Document(file_path)
            paragraphs = []
            for para in doc.paragraphs:
                if para.text.strip():
                    paragraphs.append(para.text)
            
            # Also extract text from tables
            for table in doc.tables:
                for row in table.rows:
                    row_text = []
                    for cell in row.cells:
                        if cell.text.strip():
                            row_text.append(cell.text.strip())
                    if row_text:
                        paragraphs.append(' | '.join(row_text))
            
            return '\n'.join(paragraphs)
        except ImportError:
            logger.warning("python-docx not installed, trying alternative method")
            # Fallback: try using zipfile to extract document.xml
            return _parse_docx_fallback(file_path)
    except Exception as e:
        logger.error(f"Error parsing DOCX: {str(e)}")
        return f"Error parsing DOCX file: {str(e)}"


def _parse_docx_fallback(file_path: str) -> str:
    """Fallback DOCX parser using zipfile"""
    try:
        import zipfile
        import xml.etree.ElementTree as ET
        
        with zipfile.ZipFile(file_path, 'r') as zip_ref:
            if 'word/document.xml' in zip_ref.namelist():
                xml_content = zip_ref.read('word/document.xml')
                root = ET.fromstring(xml_content)
                
                # Extract text from XML
                ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
                texts = []
                for t in root.findall('.//w:t', ns):
                    if t.text:
                        texts.append(t.text)
                
                return ' '.join(texts)
        return ""
    except Exception as e:
        logger.error(f"Error in fallback DOCX parsing: {str(e)}")
        return ""


def _parse_pdf(file_path: str) -> str:
    """Parse PDF file"""
    try:
        try:
            import PyPDF2
            content = []
            with open(file_path, 'rb') as file:
                pdf_reader = PyPDF2.PdfReader(file)
                for page in pdf_reader.pages:
                    content.append(page.extract_text())
            return '\n'.join(content)
        except ImportError:
            logger.warning("PyPDF2 not installed, cannot parse PDF")
            return "PDF parsing requires PyPDF2 library"
    except Exception as e:
        logger.error(f"Error parsing PDF: {str(e)}")
        return f"Error parsing PDF: {str(e)}"


def _parse_text_file(file_path: str) -> str:
    """Parse plain text files"""
    try:
        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            return f.read()
    except Exception as e:
        logger.error(f"Error reading text file: {str(e)}")
        return f"Error reading file: {str(e)}"


def _parse_excel(file_path: str) -> str:
    """Parse Excel files"""
    try:
        try:
            import pandas as pd
            content = []
            if file_path.endswith('.xls'):
                df = pd.read_excel(file_path, engine='xlrd')
            else:
                df = pd.read_excel(file_path, engine='openpyxl')
            
            # Convert DataFrame to text representation
            content.append(df.to_string())
            return '\n'.join(content)
        except ImportError:
            logger.warning("pandas not installed, cannot parse Excel")
            return "Excel parsing requires pandas library"
    except Exception as e:
        logger.error(f"Error parsing Excel: {str(e)}")
        return f"Error parsing Excel: {str(e)}"


def _parse_zip(file_path: str) -> str:
    """Parse ZIP files - extract and parse contents"""
    try:
        import zipfile
        contents = []
        with zipfile.ZipFile(file_path, 'r') as zip_ref:
            file_list = zip_ref.namelist()
            # Filter out system files and directories
            relevant_files = [f for f in file_list if not f.endswith('/') and 
                            not any(x in f.lower() for x in ['__macosx', '.ds_store', 'thumbs.db'])]
            
            # Limit to first 20 files to avoid processing too much
            for filename in relevant_files[:20]:
                try:
                    file_content = zip_ref.read(filename)
                    # Try to decode as text
                    try:
                        text_content = file_content.decode('utf-8')
                        contents.append(f"---FILE: {filename}\n{text_content}\n")
                    except UnicodeDecodeError:
                        # If not text, skip or note it
                        contents.append(f"---FILE: {filename} (binary file, skipped)\n")
                except Exception as e:
                    logger.warning(f"Error reading {filename} from ZIP: {str(e)}")
                    continue
        
        return '\n'.join(contents) if contents else "ZIP file contains no readable text files"
    except Exception as e:
        logger.error(f"Error parsing ZIP: {str(e)}")
        return f"Error parsing ZIP: {str(e)}"

