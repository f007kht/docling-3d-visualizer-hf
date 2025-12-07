/**
 * Visualization utility functions
 * Constants and helper functions for 3D visualization
 */

// Visualization constants
const VISUALIZATION_CONSTANTS = {
    SCALE_FACTOR: 0.3,
    PAGE_SPACING: 20,
    PAGE_OFFSET: -50,
    POINT_SIZE_DIVISOR: 300.0,
    LOD_MIN_FACTOR: 0.3,
    LOD_MAX_FACTOR: 1.0,
    BBOX_CENTER_X: 300,
    BBOX_CENTER_Y: 400,
    TEXT_LENGTH_DIVISOR: 20,
    MIN_PARTICLE_SIZE: 1,
    MAX_PARTICLE_SIZE: 5
};

/**
 * Dispose Three.js particle system resources
 * @param {THREE.Points} particles - Particle system to dispose
 */
function disposeParticleSystem(particles) {
    if (!particles) return;
    
    // Dispose geometry
    if (particles.geometry) {
        particles.geometry.dispose();
    }
    
    // Dispose material
    if (particles.material) {
        // Dispose shader uniforms if any
        if (particles.material.uniforms) {
            Object.keys(particles.material.uniforms).forEach(key => {
                const uniform = particles.material.uniforms[key];
                if (uniform.value && uniform.value.dispose) {
                    uniform.value.dispose();
                }
            });
        }
        particles.material.dispose();
    }
    
    // Clear userData
    if (particles.userData) {
        particles.userData.metadata = null;
        particles.userData.elements = null;
    }
}

/**
 * Calculate 3D position from bbox
 * @param {Object} bbox - Bounding box {l, t, r, b}
 * @param {number} page - Page number
 * @returns {Object} - {x, y, z} position
 */
function calculate3DPosition(bbox, page) {
    const x = ((bbox.l + bbox.r) / 2 - VISUALIZATION_CONSTANTS.BBOX_CENTER_X) * VISUALIZATION_CONSTANTS.SCALE_FACTOR;
    const y = (VISUALIZATION_CONSTANTS.BBOX_CENTER_Y - (bbox.t + bbox.b) / 2) * VISUALIZATION_CONSTANTS.SCALE_FACTOR;
    const z = page * VISUALIZATION_CONSTANTS.PAGE_SPACING + VISUALIZATION_CONSTANTS.PAGE_OFFSET;
    
    return { x, y, z };
}

/**
 * Calculate particle size from text length
 * @param {number} textLength - Length of text
 * @returns {number} - Particle size
 */
function calculateParticleSize(textLength) {
    const size = textLength / VISUALIZATION_CONSTANTS.TEXT_LENGTH_DIVISOR;
    return Math.min(
        VISUALIZATION_CONSTANTS.MAX_PARTICLE_SIZE, 
        Math.max(VISUALIZATION_CONSTANTS.MIN_PARTICLE_SIZE, size)
    );
}

