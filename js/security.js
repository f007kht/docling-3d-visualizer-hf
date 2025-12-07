/**
 * Security utilities for Docling visualization
 * Provides input validation, sanitization, and security checks
 */

// Maximum file size: 100MB
const MAX_FILE_SIZE = 100 * 1024 * 1024;

// Maximum elements to prevent memory issues
const MAX_ELEMENTS = 10000;

/**
 * Sanitize HTML string to prevent XSS
 * @param {string} str - String to sanitize
 * @returns {string} - Sanitized string
 */
function sanitizeHTML(str) {
    if (typeof str !== 'string') return '';
    
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

/**
 * Escape HTML entities
 * @param {string} str - String to escape
 * @returns {string} - Escaped string
 */
function escapeHTML(str) {
    if (typeof str !== 'string') return '';
    
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    
    return str.replace(/[&<>"']/g, m => map[m]);
}

/**
 * Validate Docling JSON structure
 * @param {Object} data - JSON data to validate
 * @param {number} fileSize - File size in bytes (optional)
 * @returns {Object} - { valid: boolean, error: string|null }
 */
function validateDoclingJSON(data, fileSize = null) {
    // Check if data exists
    if (!data || typeof data !== 'object') {
        return { valid: false, error: 'Invalid JSON structure: data is not an object' };
    }
    
    // Check file size
    if (fileSize !== null && fileSize > MAX_FILE_SIZE) {
        return { 
            valid: false, 
            error: `File too large: ${(fileSize / 1024 / 1024).toFixed(2)}MB. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB` 
        };
    }
    
    // Check for texts array (support multiple formats)
    const texts = data.texts || data.docling_json?.texts || data.main_text || [];
    
    if (!Array.isArray(texts)) {
        return { valid: false, error: 'Invalid document structure: texts must be an array' };
    }
    
    // Check element count
    if (texts.length > MAX_ELEMENTS) {
        return { 
            valid: false, 
            error: `Too many elements: ${texts.length}. Maximum ${MAX_ELEMENTS} elements supported` 
        };
    }
    
    if (texts.length === 0) {
        return { valid: false, error: 'Document contains no text elements' };
    }
    
    // Validate text elements structure
    for (let i = 0; i < Math.min(texts.length, 100); i++) { // Sample first 100
        const element = texts[i];
        
        if (typeof element !== 'object' || element === null) {
            return { valid: false, error: `Invalid element at index ${i}: must be an object` };
        }
        
        // Validate prov array if present
        if (element.prov && Array.isArray(element.prov) && element.prov.length > 0) {
            const prov = element.prov[0];
            
            // Validate bbox
            if (prov.bbox && typeof prov.bbox === 'object') {
                const bbox = prov.bbox;
                const requiredFields = ['l', 't', 'r', 'b'];
                
                for (const field of requiredFields) {
                    if (typeof bbox[field] !== 'number' || !isFinite(bbox[field])) {
                        return { 
                            valid: false, 
                            error: `Invalid bbox.${field} at element ${i}: must be a finite number` 
                        };
                    }
                }
            }
            
            // Validate page number
            if (prov.page_no !== undefined && prov.page !== undefined) {
                const page = prov.page_no || prov.page;
                if (typeof page !== 'number' || page < 0 || !isFinite(page)) {
                    return { 
                        valid: false, 
                        error: `Invalid page number at element ${i}: must be a non-negative number` 
                    };
                }
            }
        }
    }
    
    // Validate pages object if present
    if (data.pages && typeof data.pages !== 'object') {
        return { valid: false, error: 'Invalid pages structure: must be an object' };
    }
    
    return { valid: true, error: null };
}

/**
 * Check file before loading
 * @param {File} file - File object
 * @returns {Object} - { valid: boolean, error: string|null }
 */
function validateFile(file) {
    if (!file) {
        return { valid: false, error: 'No file provided' };
    }
    
    // Check file type
    if (!file.name.endsWith('.json') && file.type !== 'application/json') {
        return { valid: false, error: 'Invalid file type. Only JSON files are supported' };
    }
    
    // Check file size
    if (file.size > MAX_FILE_SIZE) {
        return { 
            valid: false, 
            error: `File too large: ${(file.size / 1024 / 1024).toFixed(2)}MB. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB` 
        };
    }
    
    return { valid: true, error: null };
}

