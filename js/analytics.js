/**
 * Analytics engine for Docling document analysis
 * Provides structure, spatial, and content analysis
 */

/**
 * Analyze document structure
 * @param {Object} doc - Docling document
 * @returns {Object} - Structure analysis results
 */
function analyzeDocumentStructure(doc) {
    if (!doc || (doc === null || doc === undefined)) {
        return {
            totalElements: 0,
            labelDistribution: {},
            labelTypes: [],
            maxDepth: 0,
            groupCount: 0,
            groupTypes: [],
            pictureCount: 0,
            tableCount: 0,
            hasHierarchy: false
        };
    }
    
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    const body = doc.body || doc.docling_json?.body || {};
    const groups = doc.groups || doc.docling_json?.groups || [];
    const pictures = doc.pictures || doc.docling_json?.pictures || [];
    const tables = doc.tables || doc.docling_json?.tables || [];
    
    // Label distribution
    const labelCounts = {};
    const labelTypes = new Set();
    
    texts.forEach(element => {
        const label = element.label || 'unknown';
        labelCounts[label] = (labelCounts[label] || 0) + 1;
        labelTypes.add(label);
    });
    
    // Hierarchy depth analysis
    let maxDepth = 0;
    function calculateDepth(node, currentDepth = 0) {
        if (currentDepth > maxDepth) maxDepth = currentDepth;
        if (node.children && Array.isArray(node.children)) {
            node.children.forEach(child => {
                if (child.cref) {
                    calculateDepth(child, currentDepth + 1);
                }
            });
        }
    }
    
    if (body && body.children) {
        body.children.forEach(child => calculateDepth(child, 1));
    }
    
    // Group distribution
    const groupCount = groups.length;
    const groupTypes = new Set(groups.map(g => g.label || 'unknown'));
    
    return {
        totalElements: texts.length,
        labelDistribution: labelCounts,
        labelTypes: Array.from(labelTypes),
        maxDepth: maxDepth,
        groupCount: groupCount,
        groupTypes: Array.from(groupTypes),
        pictureCount: pictures.length,
        tableCount: tables.length,
        hasHierarchy: maxDepth > 0
    };
}

/**
 * Analyze spatial patterns
 * @param {Object} doc - Docling document
 * @returns {Object} - Spatial analysis results
 */
function analyzeSpatialPatterns(doc) {
    if (!doc || (doc === null || doc === undefined)) {
        return {
            pageDensity: {},
            avgBboxSize: { width: 0, height: 0, area: 0 },
            avgBboxByLabel: {},
            bboxPositions: { x: [], y: [] },
            pageCoverage: {},
            totalPages: 0
        };
    }
    
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    const pages = doc.pages || doc.docling_json?.pages || {};
    
    // Page density
    const pageElementCounts = {};
    const pageTextDensity = {};
    
    // Bbox statistics
    const bboxSizes = [];
    const bboxPositions = { x: [], y: [] };
    const labelBboxSizes = {};
    
    texts.forEach(element => {
        if (element.prov && element.prov[0] && element.prov[0].bbox) {
            const bbox = element.prov[0].bbox;
            const page = element.prov[0].page_no || element.prov[0].page || 0;
            
            // Page density
            pageElementCounts[page] = (pageElementCounts[page] || 0) + 1;
            
            // Bbox size
            const width = bbox.r - bbox.l;
            const height = bbox.t - bbox.b;
            const area = width * height;
            bboxSizes.push({ width, height, area });
            
            // Position
            bboxPositions.x.push((bbox.l + bbox.r) / 2);
            bboxPositions.y.push((bbox.t + bbox.b) / 2);
            
            // By label
            const label = element.label || 'unknown';
            if (!labelBboxSizes[label]) {
                labelBboxSizes[label] = [];
            }
            labelBboxSizes[label].push({ width, height, area });
        }
    });
    
    // Calculate averages
    const avgBboxSize = bboxSizes.length > 0 ? {
        width: bboxSizes.reduce((sum, b) => sum + b.width, 0) / bboxSizes.length,
        height: bboxSizes.reduce((sum, b) => sum + b.height, 0) / bboxSizes.length,
        area: bboxSizes.reduce((sum, b) => sum + b.area, 0) / bboxSizes.length
    } : { width: 0, height: 0, area: 0 };
    
    // Average by label
    const avgBboxByLabel = {};
    Object.keys(labelBboxSizes).forEach(label => {
        const sizes = labelBboxSizes[label];
        avgBboxByLabel[label] = {
            width: sizes.reduce((sum, b) => sum + b.width, 0) / sizes.length,
            height: sizes.reduce((sum, b) => sum + b.height, 0) / sizes.length,
            area: sizes.reduce((sum, b) => sum + b.area, 0) / sizes.length
        };
    });
    
    // Page coverage (if page dimensions available)
    const pageCoverage = {};
    Object.keys(pages).forEach(pageNum => {
        const page = pages[pageNum];
        if (page.size) {
            const pageArea = page.size.width * page.size.height;
            const elementsOnPage = texts.filter(t => {
                const p = t.prov?.[0]?.page_no || t.prov?.[0]?.page || 0;
                return p.toString() === pageNum;
            });
            
            let coveredArea = 0;
            elementsOnPage.forEach(e => {
                if (e.prov?.[0]?.bbox) {
                    const bbox = e.prov[0].bbox;
                    coveredArea += (bbox.r - bbox.l) * (bbox.t - bbox.b);
                }
            });
            
            pageCoverage[pageNum] = {
                coverage: pageArea > 0 ? (coveredArea / pageArea) * 100 : 0,
                elementCount: elementsOnPage.length
            };
        }
    });
    
    return {
        pageDensity: pageElementCounts,
        avgBboxSize: avgBboxSize,
        avgBboxByLabel: avgBboxByLabel,
        bboxPositions: bboxPositions,
        pageCoverage: pageCoverage,
        totalPages: Object.keys(pageElementCounts).length
    };
}

/**
 * Analyze geometric properties of bounding boxes
 * @param {Object} doc - Docling document
 * @returns {Object} - Geometric analysis results
 */
function analyzeGeometry(doc) {
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    
    const widths = [];
    const heights = [];
    const areas = [];
    const aspectRatios = [];
    const positions = { x: [], y: [] };
    
    // Calculate overlap statistics
    const overlaps = [];
    let totalOverlapArea = 0;
    
    texts.forEach((element, i) => {
        if (element.prov && element.prov[0] && element.prov[0].bbox) {
            const bbox = element.prov[0].bbox;
            const page = element.prov[0].page_no || element.prov[0].page || 0;
            
            const width = bbox.r - bbox.l;
            const height = bbox.t - bbox.b;
            const area = width * height;
            const aspectRatio = height > 0 ? width / height : 1;
            
            widths.push(width);
            heights.push(height);
            areas.push(area);
            aspectRatios.push(aspectRatio);
            positions.x.push((bbox.l + bbox.r) / 2);
            positions.y.push((bbox.t + bbox.b) / 2);
            
            // Check for overlaps with other elements on same page
            texts.slice(i + 1).forEach(other => {
                if (other.prov && other.prov[0] && other.prov[0].bbox) {
                    const otherPage = other.prov[0].page_no || other.prov[0].page || 0;
                    if (page === otherPage) {
                        const otherBbox = other.prov[0].bbox;
                        const overlap = calculateOverlap(bbox, otherBbox);
                        if (overlap > 0) {
                            overlaps.push(overlap);
                            totalOverlapArea += overlap;
                        }
                    }
                }
            });
        }
    });
    
    // Calculate alignment patterns
    const alignmentStats = calculateAlignment(texts);
    
    // Calculate spacing statistics
    const spacingStats = calculateSpacing(texts);
    
    return {
        dimensions: {
            width: {
                min: widths.length > 0 ? Math.min(...widths) : 0,
                max: widths.length > 0 ? Math.max(...widths) : 0,
                avg: widths.length > 0 ? widths.reduce((a, b) => a + b, 0) / widths.length : 0,
                median: widths.length > 0 ? widths.sort((a, b) => a - b)[Math.floor(widths.length / 2)] : 0
            },
            height: {
                min: heights.length > 0 ? Math.min(...heights) : 0,
                max: heights.length > 0 ? Math.max(...heights) : 0,
                avg: heights.length > 0 ? heights.reduce((a, b) => a + b, 0) / heights.length : 0,
                median: heights.length > 0 ? heights.sort((a, b) => a - b)[Math.floor(heights.length / 2)] : 0
            },
            area: {
                min: areas.length > 0 ? Math.min(...areas) : 0,
                max: areas.length > 0 ? Math.max(...areas) : 0,
                avg: areas.length > 0 ? areas.reduce((a, b) => a + b, 0) / areas.length : 0,
                median: areas.length > 0 ? areas.sort((a, b) => a - b)[Math.floor(areas.length / 2)] : 0
            },
            aspectRatio: {
                min: aspectRatios.length > 0 ? Math.min(...aspectRatios) : 0,
                max: aspectRatios.length > 0 ? Math.max(...aspectRatios) : 0,
                avg: aspectRatios.length > 0 ? aspectRatios.reduce((a, b) => a + b, 0) / aspectRatios.length : 0,
                median: aspectRatios.length > 0 ? aspectRatios.sort((a, b) => a - b)[Math.floor(aspectRatios.length / 2)] : 0
            }
        },
        overlaps: {
            count: overlaps.length,
            totalArea: totalOverlapArea,
            avgOverlap: overlaps.length > 0 ? totalOverlapArea / overlaps.length : 0
        },
        alignment: alignmentStats,
        spacing: spacingStats,
        positions: positions
    };
}

/**
 * Calculate overlap area between two bounding boxes
 */
function calculateOverlap(bbox1, bbox2) {
    const xOverlap = Math.max(0, Math.min(bbox1.r, bbox2.r) - Math.max(bbox1.l, bbox2.l));
    const yOverlap = Math.max(0, Math.min(bbox1.t, bbox2.t) - Math.max(bbox1.b, bbox2.b));
    return xOverlap * yOverlap;
}

/**
 * Calculate alignment patterns
 */
function calculateAlignment(texts) {
    const xAlignments = { left: 0, center: 0, right: 0 };
    const yAlignments = { top: 0, center: 0, bottom: 0 };
    
    // Group by page
    const byPage = {};
    texts.forEach(element => {
        if (element.prov && element.prov[0] && element.prov[0].bbox) {
            const page = element.prov[0].page_no || element.prov[0].page || 0;
            if (!byPage[page]) byPage[page] = [];
            byPage[page].push(element);
        }
    });
    
    // Analyze alignment per page
    Object.values(byPage).forEach(pageElements => {
        if (pageElements.length < 2) return;
        
        const xPositions = pageElements.map(e => {
            const bbox = e.prov[0].bbox;
            return { left: bbox.l, center: (bbox.l + bbox.r) / 2, right: bbox.r };
        });
        
        // Simple alignment detection (within 10px tolerance)
        const tolerance = 10;
        // This is simplified - full implementation would cluster positions
    });
    
    return {
        xAlignments: xAlignments,
        yAlignments: yAlignments
    };
}

/**
 * Calculate spacing statistics
 */
function calculateSpacing(texts) {
    const horizontalSpacings = [];
    const verticalSpacings = [];
    
    // Group by page
    const byPage = {};
    texts.forEach(element => {
        if (element.prov && element.prov[0] && element.prov[0].bbox) {
            const page = element.prov[0].page_no || element.prov[0].page || 0;
            if (!byPage[page]) byPage[page] = [];
            byPage[page].push(element);
        }
    });
    
    // Calculate spacing between adjacent elements
    Object.values(byPage).forEach(pageElements => {
        pageElements.sort((a, b) => {
            const aY = (a.prov[0].bbox.t + a.prov[0].bbox.b) / 2;
            const bY = (b.prov[0].bbox.t + b.prov[0].bbox.b) / 2;
            return aY - bY;
        });
        
        for (let i = 0; i < pageElements.length - 1; i++) {
            const bbox1 = pageElements[i].prov[0].bbox;
            const bbox2 = pageElements[i + 1].prov[0].bbox;
            const spacing = Math.max(0, bbox2.b - bbox1.t);
            verticalSpacings.push(spacing);
        }
    });
    
    return {
        horizontal: {
            min: horizontalSpacings.length > 0 ? Math.min(...horizontalSpacings) : 0,
            max: horizontalSpacings.length > 0 ? Math.max(...horizontalSpacings) : 0,
            avg: horizontalSpacings.length > 0 ? horizontalSpacings.reduce((a, b) => a + b, 0) / horizontalSpacings.length : 0
        },
        vertical: {
            min: verticalSpacings.length > 0 ? Math.min(...verticalSpacings) : 0,
            max: verticalSpacings.length > 0 ? Math.max(...verticalSpacings) : 0,
            avg: verticalSpacings.length > 0 ? verticalSpacings.reduce((a, b) => a + b, 0) / verticalSpacings.length : 0
        }
    };
}

/**
 * Analyze content statistics
 * @param {Object} doc - Docling document
 * @returns {Object} - Content analysis results
 */
function analyzeContent(doc) {
    if (!doc || (doc === null || doc === undefined)) {
        return {
            totalCharacters: 0,
            totalWords: 0,
            avgTextLength: 0,
            avgWordCount: 0,
            avgTextLengthByLabel: {},
            textLengthDistribution: { min: 0, max: 0, median: 0 },
            hyperlinkCount: 0,
            formattingCount: 0,
            levelDistribution: {},
            pageElementCounts: {},
            pageTextDensity: {}
        };
    }
    
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    
    // Text metrics
    const textLengths = [];
    const textLengthsByLabel = {};
    const wordCounts = [];
    const hyperlinkCount = texts.filter(t => t.hyperlink).length;
    const formattingCount = texts.filter(t => t.formatting).length;
    const levelDistribution = {};
    
    let totalCharacters = 0;
    let totalWords = 0;
    
    texts.forEach(element => {
        const text = element.text || element.orig || '';
        const length = text.length;
        const words = text.split(/\s+/).filter(w => w.length > 0).length;
        
        textLengths.push(length);
        wordCounts.push(words);
        totalCharacters += length;
        totalWords += words;
        
        const label = element.label || 'unknown';
        if (!textLengthsByLabel[label]) {
            textLengthsByLabel[label] = [];
        }
        textLengthsByLabel[label].push(length);
        
        if (element.level !== undefined) {
            levelDistribution[element.level] = (levelDistribution[element.level] || 0) + 1;
        }
    });
    
    // Calculate averages
    const avgTextLength = textLengths.length > 0 ? totalCharacters / textLengths.length : 0;
    const avgWordCount = wordCounts.length > 0 ? totalWords / wordCounts.length : 0;
    
    const avgTextLengthByLabel = {};
    Object.keys(textLengthsByLabel).forEach(label => {
        const lengths = textLengthsByLabel[label];
        avgTextLengthByLabel[label] = lengths.reduce((sum, l) => sum + l, 0) / lengths.length;
    });
    
    // Page analysis
    const pageElementCounts = {};
    const pageTextDensity = {};
    
    texts.forEach(element => {
        const page = element.prov?.[0]?.page_no || element.prov?.[0]?.page || 0;
        pageElementCounts[page] = (pageElementCounts[page] || 0) + 1;
        
        const text = element.text || element.orig || '';
        if (!pageTextDensity[page]) {
            pageTextDensity[page] = { characters: 0, words: 0, elements: 0 };
        }
        pageTextDensity[page].characters += text.length;
        pageTextDensity[page].words += text.split(/\s+/).filter(w => w.length > 0).length;
        pageTextDensity[page].elements += 1;
    });
    
    return {
        totalCharacters: totalCharacters,
        totalWords: totalWords,
        avgTextLength: avgTextLength,
        avgWordCount: avgWordCount,
        avgTextLengthByLabel: avgTextLengthByLabel,
        textLengthDistribution: {
            min: textLengths.length > 0 ? Math.min(...textLengths) : 0,
            max: textLengths.length > 0 ? Math.max(...textLengths) : 0,
            median: textLengths.length > 0 ? textLengths.sort((a, b) => a - b)[Math.floor(textLengths.length / 2)] : 0
        },
        hyperlinkCount: hyperlinkCount,
        formattingCount: formattingCount,
        levelDistribution: levelDistribution,
        pageElementCounts: pageElementCounts,
        pageTextDensity: pageTextDensity
    };
}

/**
 * Compare multiple documents
 * @param {Array<Object>} docs - Array of documents to compare
 * @returns {Object} - Comparison results
 */
function compareDocuments(docs) {
    if (!docs || docs.length === 0) return null;
    
    // Filter out null/undefined documents
    const validDocs = docs.filter(doc => doc !== null && doc !== undefined);
    if (validDocs.length === 0) return null;
    
    const analyses = validDocs.map(doc => {
        try {
            return {
                structure: analyzeDocumentStructure(doc),
                spatial: analyzeSpatialPatterns(doc),
                content: analyzeContent(doc)
            };
        } catch (error) {
            console.error('Error analyzing document:', error);
            // Return empty analysis for failed documents
            return {
                structure: { totalElements: 0, labelDistribution: {}, labelTypes: [], maxDepth: 0, groupCount: 0, groupTypes: [], pictureCount: 0, tableCount: 0, hasHierarchy: false },
                spatial: { pageDensity: {}, avgBboxSize: { width: 0, height: 0, area: 0 }, avgBboxByLabel: {}, bboxPositions: { x: [], y: [] }, pageCoverage: {}, totalPages: 0 },
                content: { totalCharacters: 0, totalWords: 0, avgTextLength: 0, avgWordCount: 0, avgTextLengthByLabel: {}, textLengthDistribution: { min: 0, max: 0, median: 0 }, hyperlinkCount: 0, formattingCount: 0, levelDistribution: {}, pageElementCounts: {}, pageTextDensity: {} }
            };
        }
    });
    
    // Aggregate statistics
    const aggregate = {
        avgElements: analyses.reduce((sum, a) => sum + a.structure.totalElements, 0) / analyses.length,
        avgPages: analyses.reduce((sum, a) => sum + a.spatial.totalPages, 0) / analyses.length,
        avgCharacters: analyses.reduce((sum, a) => sum + a.content.totalCharacters, 0) / analyses.length,
        minElements: Math.min(...analyses.map(a => a.structure.totalElements)),
        maxElements: Math.max(...analyses.map(a => a.structure.totalElements)),
        minPages: Math.min(...analyses.map(a => a.spatial.totalPages)),
        maxPages: Math.max(...analyses.map(a => a.spatial.totalPages))
    };
    
    // Label distribution comparison
    const allLabels = new Set();
    analyses.forEach(a => {
        a.structure.labelTypes.forEach(label => allLabels.add(label));
    });
    
    const labelComparison = {};
    Array.from(allLabels).forEach(label => {
        labelComparison[label] = analyses.map(a => a.structure.labelDistribution[label] || 0);
    });
    
    return {
        documents: analyses,
        aggregate: aggregate,
        labelComparison: labelComparison,
        count: validDocs.length
    };
}

/**
 * Filter elements based on criteria
 * @param {Array} elements - Elements to filter
 * @param {Object} filters - Filter criteria
 * @returns {Array} - Filtered elements
 */
function filterElements(elements, filters) {
    let filtered = [...elements];
    
    // Label filter
    if (filters.labels && filters.labels.length > 0) {
        filtered = filtered.filter(e => {
            const label = e.label || 'unknown';
            return filters.labels.includes(label);
        });
    }
    
    // Page range filter
    if (filters.pageRange) {
        const { min, max } = filters.pageRange;
        filtered = filtered.filter(e => {
            const page = e.prov?.[0]?.page_no || e.prov?.[0]?.page || 0;
            return page >= min && page <= max;
        });
    }
    
    // Text search
    if (filters.searchText && filters.searchText.trim()) {
        const searchLower = filters.searchText.toLowerCase();
        filtered = filtered.filter(e => {
            const text = (e.text || e.orig || '').toLowerCase();
            return text.includes(searchLower);
        });
    }
    
    // Size filter
    if (filters.sizeRange) {
        const { min, max } = filters.sizeRange;
        filtered = filtered.filter(e => {
            if (!e.prov?.[0]?.bbox) return false;
            const bbox = e.prov[0].bbox;
            const area = (bbox.r - bbox.l) * (bbox.t - bbox.b);
            return area >= min && area <= max;
        });
    }
    
    return filtered;
}

// ============================================================================
// LAYOUT & GEOMETRY LAYER ANALYTICS
// ============================================================================

/**
 * Analyze per-page layout features
 * @param {Object} doc - Docling document
 * @returns {Object} - Per-page layout analysis
 */
function analyzePerPageLayout(doc) {
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    const pictures = doc.pictures || doc.docling_json?.pictures || [];
    const pages = doc.pages || doc.docling_json?.pages || {};
    
    const pageAnalyses = {};
    
    // Get page dimensions (assume standard if not available)
    const defaultPageWidth = 612; // US Letter width in points
    const defaultPageHeight = 792; // US Letter height in points
    
    // Group elements by page
    const elementsByPage = {};
    texts.forEach(element => {
        const prov = element.prov?.[0];
        if (prov && prov.bbox) {
            const pageNo = prov.page_no || prov.page || 0;
            if (!elementsByPage[pageNo]) {
                elementsByPage[pageNo] = { texts: [], pictures: [] };
            }
            elementsByPage[pageNo].texts.push(element);
        }
    });
    
    pictures.forEach(pic => {
        const prov = pic.prov?.[0];
        if (prov && prov.bbox) {
            const pageNo = prov.page_no || prov.page || 0;
            if (!elementsByPage[pageNo]) {
                elementsByPage[pageNo] = { texts: [], pictures: [] };
            }
            elementsByPage[pageNo].pictures.push(pic);
        }
    });
    
    // Analyze each page
    Object.keys(elementsByPage).forEach(pageNo => {
        const pageElements = elementsByPage[pageNo];
        const page = pages[pageNo] || {};
        const pageWidth = page.size?.width || defaultPageWidth;
        const pageHeight = page.size?.height || defaultPageHeight;
        const pageArea = pageWidth * pageHeight;
        
        // Calculate text density
        const textElements = pageElements.texts;
        const bboxArea = textElements.reduce((sum, e) => {
            const bbox = e.prov[0].bbox;
            return sum + ((bbox.r - bbox.l) * (bbox.t - bbox.b));
        }, 0);
        
        const textDensity = textElements.length / pageArea * 10000; // elements per 10k sq units
        const textAreaRatio = bboxArea / pageArea;
        const whitespaceRatio = 1 - textAreaRatio;
        
        // Column structure detection using projection profiles
        const columnStructure = detectColumnStructure(textElements, pageWidth);
        
        // Header/footer consistency
        const headerFooter = analyzeHeaderFooterConsistency(textElements, pageHeight);
        
        // Table/figure footprint
        const tableArea = textElements
            .filter(e => e.label === 'table' || e.label === 'table_caption')
            .reduce((sum, e) => {
                const bbox = e.prov[0].bbox;
                return sum + ((bbox.r - bbox.l) * (bbox.t - bbox.b));
            }, 0);
        
        const figureArea = pageElements.pictures.reduce((sum, pic) => {
            const bbox = pic.prov?.[0]?.bbox;
            if (bbox) {
                return sum + ((bbox.r - bbox.l) * (bbox.t - bbox.b));
            }
            return sum;
        }, 0);
        
        const tableRatio = tableArea / pageArea;
        const figureRatio = figureArea / pageArea;
        
        // Location analysis (top/middle/bottom)
        const locationAnalysis = analyzeElementLocations(textElements, pageHeight);
        
        pageAnalyses[pageNo] = {
            textDensity,
            textAreaRatio,
            whitespaceRatio,
            columnStructure,
            headerFooter,
            tableRatio,
            figureRatio,
            locationAnalysis,
            elementCount: textElements.length + pageElements.pictures.length,
            pageArea
        };
    });
    
    return pageAnalyses;
}

/**
 * Detect column structure using projection profiles
 */
function detectColumnStructure(elements, pageWidth) {
    if (elements.length === 0) return { columnCount: 1, confidence: 0 };
    
    // Create horizontal projection profile
    const profile = new Array(Math.ceil(pageWidth / 10)).fill(0);
    
    elements.forEach(e => {
        if (e.prov?.[0]?.bbox) {
            const bbox = e.prov[0].bbox;
            const start = Math.floor(bbox.l / 10);
            const end = Math.ceil(bbox.r / 10);
            for (let i = start; i < end && i < profile.length; i++) {
                profile[i]++;
            }
        }
    });
    
    // Find peaks (columns)
    const threshold = Math.max(...profile) * 0.3;
    const peaks = [];
    let inPeak = false;
    let peakStart = 0;
    
    for (let i = 0; i < profile.length; i++) {
        if (profile[i] > threshold && !inPeak) {
            inPeak = true;
            peakStart = i;
        } else if (profile[i] <= threshold && inPeak) {
            inPeak = false;
            peaks.push({ start: peakStart, end: i });
        }
    }
    
    const columnCount = Math.max(1, peaks.length);
    const confidence = peaks.length > 0 ? Math.min(1, peaks.length / 3) : 0;
    
    return { columnCount, confidence, peaks };
}

/**
 * Analyze header/footer consistency
 */
function analyzeHeaderFooterConsistency(elements, pageHeight) {
    const headers = elements.filter(e => e.label === 'section_header' || e.label === 'page_header');
    const footers = elements.filter(e => e.label === 'page_footer');
    
    const headerYPositions = headers.map(e => {
        const bbox = e.prov?.[0]?.bbox;
        return bbox ? (bbox.t + bbox.b) / 2 : null;
    }).filter(y => y !== null);
    
    const footerYPositions = footers.map(e => {
        const bbox = e.prov?.[0]?.bbox;
        return bbox ? (bbox.t + bbox.b) / 2 : null;
    }).filter(y => y !== null);
    
    const headerVariance = headerYPositions.length > 1 
        ? calculateVariance(headerYPositions) 
        : 0;
    const footerVariance = footerYPositions.length > 1 
        ? calculateVariance(footerYPositions) 
        : 0;
    
    return {
        headerCount: headers.length,
        footerCount: footers.length,
        headerVariance,
        footerVariance,
        headerStability: headerVariance < 50 ? 'stable' : headerVariance < 200 ? 'moderate' : 'noisy',
        footerStability: footerVariance < 50 ? 'stable' : footerVariance < 200 ? 'moderate' : 'noisy'
    };
}

/**
 * Analyze element locations (top/middle/bottom)
 */
function analyzeElementLocations(elements, pageHeight) {
    const topThreshold = pageHeight * 0.2;
    const bottomThreshold = pageHeight * 0.8;
    
    let topCount = 0, middleCount = 0, bottomCount = 0;
    
    elements.forEach(e => {
        if (e.prov?.[0]?.bbox) {
            const bbox = e.prov[0].bbox;
            const centerY = (bbox.t + bbox.b) / 2;
            
            if (centerY < topThreshold) {
                topCount++;
            } else if (centerY > bottomThreshold) {
                bottomCount++;
            } else {
                middleCount++;
            }
        }
    });
    
    return { top: topCount, middle: middleCount, bottom: bottomCount };
}

/**
 * Calculate variance
 */
function calculateVariance(values) {
    if (values.length === 0) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
    return squaredDiffs.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Analyze per-document layout features
 * @param {Object} doc - Docling document
 * @returns {Object} - Document-level layout analysis
 */
function analyzeDocumentLayout(doc) {
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    const pictures = doc.pictures || doc.docling_json?.pictures || [];
    const pages = doc.pages || doc.docling_json?.pages || {};
    
    const pageAnalyses = analyzePerPageLayout(doc);
    const pageKeys = Object.keys(pageAnalyses);
    
    // Layout complexity score
    const avgRegionsPerPage = texts.length / pageKeys.length;
    const regionSizeVariance = calculateRegionSizeVariance(texts);
    const overlapCount = countOverlappingBoxes(texts);
    
    const layoutComplexity = calculateLayoutComplexity({
        pageCount: pageKeys.length,
        avgRegionsPerPage,
        regionSizeVariance,
        overlapCount
    });
    
    // Content mix signature
    const labelCounts = {};
    texts.forEach(e => {
        const label = e.label || 'unknown';
        labelCounts[label] = (labelCounts[label] || 0) + 1;
    });
    
    const totalElements = texts.length;
    const contentMix = {
        textRatio: (labelCounts.text || 0) / totalElements,
        headerRatio: (labelCounts.section_header || 0) / totalElements,
        listRatio: (labelCounts.list_item || 0) / totalElements,
        captionRatio: (labelCounts.caption || 0) / totalElements,
        tableRatio: (labelCounts.table || 0) / totalElements,
        pictureRatio: pictures.length / (totalElements + pictures.length)
    };
    
    // Visual narrative curve
    const narrativeCurve = pageKeys.map(pageNo => {
        const analysis = pageAnalyses[pageNo];
        return {
            page: parseInt(pageNo),
            textDensity: analysis.textDensity,
            figureDensity: analysis.figureRatio * 100,
            tableDensity: analysis.tableRatio * 100
        };
    });
    
    // Infer layout archetype
    const archetype = inferLayoutArchetype({
        contentMix,
        pageAnalyses,
        layoutComplexity
    });
    
    return {
        layoutComplexity,
        contentMix,
        narrativeCurve,
        archetype,
        avgRegionsPerPage,
        regionSizeVariance,
        overlapCount
    };
}

/**
 * Calculate region size variance
 */
function calculateRegionSizeVariance(texts) {
    const areas = texts
        .filter(e => e.prov?.[0]?.bbox)
        .map(e => {
            const bbox = e.prov[0].bbox;
            return (bbox.r - bbox.l) * (bbox.t - bbox.b);
        });
    
    if (areas.length === 0) return 0;
    return calculateVariance(areas);
}

/**
 * Count overlapping boxes
 */
function countOverlappingBoxes(texts) {
    let overlaps = 0;
    for (let i = 0; i < texts.length; i++) {
        const e1 = texts[i];
        if (!e1.prov?.[0]?.bbox) continue;
        const bbox1 = e1.prov[0].bbox;
        const page1 = e1.prov[0].page_no || e1.prov[0].page || 0;
        
        for (let j = i + 1; j < texts.length; j++) {
            const e2 = texts[j];
            if (!e2.prov?.[0]?.bbox) continue;
            const bbox2 = e2.prov[0].bbox;
            const page2 = e2.prov[0].page_no || e2.prov[0].page || 0;
            
            if (page1 === page2) {
                const overlap = calculateOverlap(bbox1, bbox2);
                if (overlap > 0) overlaps++;
            }
        }
    }
    return overlaps;
}

/**
 * Calculate layout complexity score (0-100)
 */
function calculateLayoutComplexity(factors) {
    const pageScore = Math.min(50, factors.pageCount * 2);
    const regionScore = Math.min(30, factors.avgRegionsPerPage * 0.5);
    const varianceScore = Math.min(15, factors.regionSizeVariance / 1000);
    const overlapScore = Math.min(5, factors.overlapCount * 0.1);
    
    return Math.round(pageScore + regionScore + varianceScore + overlapScore);
}

/**
 * Infer layout archetype
 */
function inferLayoutArchetype(factors) {
    const { contentMix, pageAnalyses, layoutComplexity } = factors;
    
    // Check for slide-like deck
    if (contentMix.pictureRatio > 0.3 && layoutComplexity < 40) {
        return { type: 'slide_deck', confidence: 0.8 };
    }
    
    // Check for scientific article (2-column, high text ratio)
    const avgColumns = Object.values(pageAnalyses)
        .reduce((sum, p) => sum + p.columnStructure.columnCount, 0) / Object.keys(pageAnalyses).length;
    if (avgColumns >= 1.8 && contentMix.textRatio > 0.7) {
        return { type: 'scientific_article', confidence: 0.75 };
    }
    
    // Check for contract (high text, low visuals)
    if (contentMix.textRatio > 0.9 && contentMix.pictureRatio < 0.05) {
        return { type: 'contract', confidence: 0.7 };
    }
    
    // Check for longform report
    if (layoutComplexity > 60 && contentMix.textRatio > 0.6) {
        return { type: 'longform_report', confidence: 0.7 };
    }
    
    return { type: 'mixed', confidence: 0.5 };
}

// ============================================================================
// PIPELINE HEALTH ANALYTICS
// ============================================================================

/**
 * Analyze pipeline health
 * @param {Object} doc - Docling document
 * @returns {Object} - Health analysis with scores
 */
function analyzePipelineHealth(doc) {
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    
    // Chunking quality
    const chunkingQuality = analyzeChunkingQuality(texts);
    
    // Layout-label consistency
    const layoutLabelConsistency = analyzeLayoutLabelConsistency(texts);
    
    // Vision/OCR quality proxies
    const ocrQuality = analyzeOCRQuality(texts);
    
    // Grounding quality
    const groundingQuality = analyzeGroundingQuality(doc);
    
    // Overall health score
    const healthScore = calculateHealthScore({
        chunking: chunkingQuality,
        layoutLabel: layoutLabelConsistency,
        ocr: ocrQuality,
        grounding: groundingQuality
    });
    
    return {
        healthScore,
        chunkingQuality,
        layoutLabelConsistency,
        ocrQuality,
        groundingQuality,
        issues: identifyHealthIssues({
            chunking: chunkingQuality,
            layoutLabel: layoutLabelConsistency,
            ocr: ocrQuality,
            grounding: groundingQuality
        })
    };
}

/**
 * Analyze chunking quality
 */
function analyzeChunkingQuality(texts) {
    const idealMinChars = 50;
    const idealMaxChars = 2000;
    
    const chunkLengths = texts.map(e => (e.text || e.orig || '').length);
    const avgLength = chunkLengths.reduce((a, b) => a + b, 0) / chunkLengths.length;
    
    const tooShort = chunkLengths.filter(l => l < idealMinChars).length;
    const tooLong = chunkLengths.filter(l => l > idealMaxChars).length;
    const idealRange = chunkLengths.filter(l => l >= idealMinChars && l <= idealMaxChars).length;
    
    const score = (idealRange / chunkLengths.length) * 100;
    
    return {
        score: Math.round(score),
        avgLength: Math.round(avgLength),
        tooShortCount: tooShort,
        tooLongCount: tooLong,
        idealRangeCount: idealRange,
        distribution: {
            min: Math.min(...chunkLengths),
            max: Math.max(...chunkLengths),
            median: chunkLengths.sort((a, b) => a - b)[Math.floor(chunkLengths.length / 2)]
        }
    };
}

/**
 * Analyze layout-label consistency
 */
function analyzeLayoutLabelConsistency(texts) {
    const headerStats = [];
    const captionStats = [];
    
    texts.forEach(e => {
        if (!e.prov?.[0]?.bbox) return;
        const bbox = e.prov[0].bbox;
        const area = (bbox.r - bbox.l) * (bbox.t - bbox.b);
        const height = bbox.t - bbox.b;
        const yPos = (bbox.t + bbox.b) / 2;
        
        if (e.label === 'section_header') {
            headerStats.push({ area, height, yPos });
        } else if (e.label === 'caption') {
            captionStats.push({ area, height, yPos });
        }
    });
    
    // Check header consistency
    const headerAreaVariance = headerStats.length > 1 ? calculateVariance(headerStats.map(s => s.area)) : 0;
    const headerHeightVariance = headerStats.length > 1 ? calculateVariance(headerStats.map(s => s.height)) : 0;
    
    // Check caption consistency (should be small and near figures)
    const avgCaptionHeight = captionStats.length > 0 
        ? captionStats.reduce((sum, s) => sum + s.height, 0) / captionStats.length 
        : 0;
    const captionHeightScore = avgCaptionHeight < 30 ? 100 : avgCaptionHeight < 50 ? 70 : 40;
    
    const score = Math.round(
        (headerStats.length > 0 ? (headerAreaVariance < 10000 ? 50 : 30) : 50) +
        (captionStats.length > 0 ? captionHeightScore : 50)
    ) / 2;
    
    return {
        score,
        headerCount: headerStats.length,
        captionCount: captionStats.length,
        headerVariance: Math.round(headerAreaVariance),
        captionAvgHeight: Math.round(avgCaptionHeight)
    };
}

/**
 * Analyze OCR quality proxies
 */
function analyzeOCRQuality(texts) {
    const suspiciousElements = [];
    
    texts.forEach(e => {
        if (!e.prov?.[0]?.bbox) return;
        const bbox = e.prov[0].bbox;
        const width = bbox.r - bbox.l;
        const height = bbox.t - bbox.b;
        const text = e.text || e.orig || '';
        const textLength = text.length;
        
        // Small, thin boxes with lots of text (OCR-sensitive)
        if (width < 50 && height < 10 && textLength > 20) {
            suspiciousElements.push({ type: 'small_thin_box', element: e });
        }
        
        // Very large boxes with short text (mis-grouping)
        const area = width * height;
        if (area > 50000 && textLength < 50) {
            suspiciousElements.push({ type: 'large_sparse_box', element: e });
        }
    });
    
    const score = Math.max(0, 100 - (suspiciousElements.length / texts.length * 100));
    
    return {
        score: Math.round(score),
        suspiciousCount: suspiciousElements.length,
        suspiciousElements: suspiciousElements.slice(0, 10) // Limit to first 10
    };
}

/**
 * Analyze grounding quality
 */
function analyzeGroundingQuality(doc) {
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    const pictures = doc.pictures || doc.docling_json?.pictures || [];
    
    let groundedCount = 0;
    let overlapConflicts = 0;
    
    texts.forEach(e => {
        if (e.prov?.[0]?.bbox && e.prov[0].page_no !== undefined) {
            groundedCount++;
        }
    });
    
    // Check for overlap conflicts with different labels
    for (let i = 0; i < texts.length; i++) {
        const e1 = texts[i];
        if (!e1.prov?.[0]?.bbox) continue;
        const bbox1 = e1.prov[0].bbox;
        const page1 = e1.prov[0].page_no || e1.prov[0].page || 0;
        
        for (let j = i + 1; j < texts.length; j++) {
            const e2 = texts[j];
            if (!e2.prov?.[0]?.bbox) continue;
            const bbox2 = e2.prov[0].bbox;
            const page2 = e2.prov[0].page_no || e2.prov[0].page || 0;
            
            if (page1 === page2 && e1.label !== e2.label) {
                const overlap = calculateOverlap(bbox1, bbox2);
                const area1 = (bbox1.r - bbox1.l) * (bbox1.t - bbox1.b);
                if (overlap > area1 * 0.5) {
                    overlapConflicts++;
                }
            }
        }
    }
    
    const groundingRatio = texts.length > 0 ? groundedCount / texts.length : 0;
    const conflictRatio = texts.length > 0 ? overlapConflicts / texts.length : 0;
    
    const score = Math.round((groundingRatio * 70) + ((1 - conflictRatio) * 30));
    
    return {
        score,
        groundedCount,
        totalCount: texts.length,
        overlapConflicts,
        groundingRatio: Math.round(groundingRatio * 100)
    };
}

/**
 * Calculate overall health score
 */
function calculateHealthScore(components) {
    const weights = {
        chunking: 0.3,
        layoutLabel: 0.25,
        ocr: 0.25,
        grounding: 0.2
    };
    
    const score = Math.round(
        components.chunking.score * weights.chunking +
        components.layoutLabel.score * weights.layoutLabel +
        components.ocr.score * weights.ocr +
        components.grounding.score * weights.grounding
    );
    
    return score;
}

/**
 * Identify health issues
 */
function identifyHealthIssues(components) {
    const issues = [];
    
    if (components.chunking.score < 70) {
        issues.push({
            severity: components.chunking.score < 50 ? 'high' : 'medium',
            category: 'chunking',
            message: `Chunk length distribution suboptimal: ${components.chunking.tooShortCount} too short, ${components.chunking.tooLongCount} too long`
        });
    }
    
    if (components.layoutLabel.score < 70) {
        issues.push({
            severity: 'medium',
            category: 'layout_label',
            message: `Layout-label consistency issues detected (headers: ${components.layoutLabel.headerVariance}, captions: ${components.layoutLabel.captionAvgHeight}px avg)`
        });
    }
    
    if (components.ocr.score < 70) {
        issues.push({
            severity: components.ocr.score < 50 ? 'high' : 'medium',
            category: 'ocr',
            message: `${components.ocr.suspiciousCount} suspicious elements detected (possible OCR or grouping issues)`
        });
    }
    
    if (components.grounding.score < 70) {
        issues.push({
            severity: 'medium',
            category: 'grounding',
            message: `Grounding issues: ${components.grounding.overlapConflicts} overlap conflicts, ${100 - components.grounding.groundingRatio}% ungrounded`
        });
    }
    
    return issues;
}

// ============================================================================
// DECISION / BUSINESS LAYER ANALYTICS
// ============================================================================

/**
 * Calculate RAG readiness score
 * @param {Object} doc - Docling document
 * @returns {Object} - RAG readiness analysis
 */
function calculateRAGReadiness(doc) {
    const layoutAnalysis = analyzeDocumentLayout(doc);
    const healthAnalysis = analyzePipelineHealth(doc);
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    const pictures = doc.pictures || doc.docling_json?.pictures || [];
    const tables = doc.tables || doc.docling_json?.tables || [];
    
    // Layout regularity
    const layoutRegularity = layoutAnalysis.layoutComplexity < 60 ? 100 : 
                            layoutAnalysis.layoutComplexity < 80 ? 70 : 40;
    
    // Table capture quality
    const tableQuality = tables.length > 0 ? 100 : 
                        texts.filter(e => e.label === 'table' || e.label === 'table_caption').length > 0 ? 70 : 40;
    
    // Diagram grounding
    const diagramGrounding = pictures.length > 0 ? 
        pictures.filter(p => p.prov?.[0]?.bbox).length / pictures.length * 100 : 100;
    
    // Missing text areas (check for large whitespace)
    const pageAnalyses = analyzePerPageLayout(doc);
    const avgWhitespace = Object.values(pageAnalyses)
        .reduce((sum, p) => sum + p.whitespaceRatio, 0) / Object.keys(pageAnalyses).length;
    const missingTextScore = avgWhitespace < 0.5 ? 100 : avgWhitespace < 0.7 ? 70 : 40;
    
    // Overall RAG readiness
    const ragScore = Math.round(
        layoutRegularity * 0.3 +
        tableQuality * 0.25 +
        diagramGrounding * 0.25 +
        missingTextScore * 0.2
    );
    
    return {
        score: ragScore,
        layoutRegularity,
        tableQuality,
        diagramGrounding: Math.round(diagramGrounding),
        missingTextScore,
        recommendations: generateRAGRecommendations({
            layoutRegularity,
            tableQuality,
            diagramGrounding,
            missingTextScore
        })
    };
}

/**
 * Generate RAG recommendations
 */
function generateRAGRecommendations(scores) {
    const recommendations = [];
    
    if (scores.layoutRegularity < 70) {
        recommendations.push('Document layout is irregular - may require custom chunking strategies');
    }
    
    if (scores.tableQuality < 70) {
        recommendations.push('Table extraction may be incomplete - verify table content');
    }
    
    if (scores.diagramGrounding < 70) {
        recommendations.push('Some diagrams may not be properly grounded with descriptions');
    }
    
    if (scores.missingTextScore < 70) {
        recommendations.push('Large whitespace areas detected - verify no text is missing');
    }
    
    if (recommendations.length === 0) {
        recommendations.push('Document appears RAG-ready');
    }
    
    return recommendations;
}

/**
 * Generate content KPI summaries for specific use cases
 * @param {Object} doc - Docling document
 * @param {String} useCase - 'vc_deck', 'contract', 'scientific', or 'general'
 * @returns {Object} - KPI summary
 */
function generateContentKPIs(doc, useCase = 'general') {
    const texts = doc.texts || doc.docling_json?.texts || doc.main_text || [];
    const pictures = doc.pictures || doc.docling_json?.pictures || [];
    const tables = doc.tables || doc.docling_json?.tables || [];
    
    const kpis = {
        general: {
            totalPages: Object.keys(doc.pages || {}).length,
            totalElements: texts.length,
            totalPictures: pictures.length,
            totalTables: tables.length,
            textRatio: texts.length / (texts.length + pictures.length + tables.length)
        }
    };
    
    if (useCase === 'vc_deck') {
        kpis.vc_deck = {
            financialTables: tables.filter(t => 
                (t.text || '').toLowerCase().includes('revenue') || 
                (t.text || '').toLowerCase().includes('funding')
            ).length,
            competitiveMatrices: texts.filter(t => 
                t.label === 'table' && (t.text || '').toLowerCase().includes('competitive')
            ).length,
            riskDisclosures: texts.filter(t => 
                (t.text || '').toLowerCase().includes('risk') || 
                (t.text || '').toLowerCase().includes('disclosure')
            ).length
        };
    } else if (useCase === 'contract') {
        kpis.contract = {
            clauseCount: texts.filter(t => 
                t.label === 'section_header' && 
                (t.text || '').match(/^\d+\.|clause|section/i)
            ).length,
            schedulesExhibits: texts.filter(t => 
                (t.text || '').toLowerCase().includes('schedule') || 
                (t.text || '').toLowerCase().includes('exhibit')
            ).length,
            signatureBlocks: texts.filter(t => 
                (t.text || '').toLowerCase().includes('signature') || 
                (t.text || '').toLowerCase().includes('signed')
            ).length
        };
    } else if (useCase === 'scientific') {
        kpis.scientific = {
            tableFigureRatio: tables.length / Math.max(1, pictures.length),
            hasIntro: texts.some(t => 
                (t.text || '').toLowerCase().includes('introduction')
            ),
            hasMethods: texts.some(t => 
                (t.text || '').toLowerCase().includes('method')
            ),
            hasResults: texts.some(t => 
                (t.text || '').toLowerCase().includes('result')
            ),
            hasDiscussion: texts.some(t => 
                (t.text || '').toLowerCase().includes('discussion')
            )
        };
    }
    
    return kpis;
}

/**
 * Analyze template consistency across documents
 * @param {Array<Object>} docs - Array of documents
 * @returns {Object} - Consistency analysis
 */
function analyzeTemplateConsistency(docs) {
    if (docs.length < 2) {
        return { consistency: 100, message: 'Need at least 2 documents for consistency analysis' };
    }
    
    const analyses = docs.map(doc => analyzeDocumentLayout(doc));
    
    // Compare content mix
    const contentMixVariances = {};
    const labels = new Set();
    analyses.forEach(a => {
        Object.keys(a.contentMix).forEach(label => labels.add(label));
    });
    
    Array.from(labels).forEach(label => {
        const values = analyses.map(a => a.contentMix[label] || 0);
        contentMixVariances[label] = calculateVariance(values);
    });
    
    // Compare layout complexity
    const complexityValues = analyses.map(a => a.layoutComplexity);
    const complexityVariance = calculateVariance(complexityValues);
    
    // Overall consistency score
    const avgVariance = Object.values(contentMixVariances).reduce((a, b) => a + b, 0) / Object.keys(contentMixVariances).length;
    const consistency = Math.max(0, 100 - (avgVariance * 100 + complexityVariance / 10));
    
    return {
        consistency: Math.round(consistency),
        contentMixVariances,
        complexityVariance: Math.round(complexityVariance),
        driftDetected: consistency < 70,
        message: consistency >= 90 ? 'High consistency' : 
                consistency >= 70 ? 'Moderate consistency' : 
                'Template drift detected'
    };
}

