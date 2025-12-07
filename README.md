---
title: Docling 3D Visualization
emoji: 📊
colorFrom: blue
colorTo: purple
sdk: static
sdk_version: 3.0.0
app_file: docling-visualization-unified.html
pinned: false
license: mit
---

# Docling 3D Visualization & Analytics

Interactive 3D visualization and analytics application for Docling document structures.

## Features

- 🎨 **3D Particle Visualization** - Interactive 3D rendering of document elements
- 📊 **Comprehensive Analytics** - Structure, spatial, content, and geometric analysis
- 🔍 **Multi-Document Comparison** - Side-by-side document analysis
- 📥 **Export Capabilities** - Export analytics, charts, and filtered data
- 🔒 **Secure** - XSS protection and input validation

## Usage

1. **Load a Document**: Click "Load JSON Document" and select a Docling JSON file
2. **Explore 3D View**: Use mouse to rotate, zoom, and pan the visualization
3. **View Analytics**: Switch to "Analytics" tab for detailed insights
4. **Compare Documents**: Load multiple documents in comparison slots
5. **Export Data**: Use the Export section to download results

## Supported Formats

- Standard Docling JSON (`texts` array)
- MongoDB format (`documents_v3_unified` with `metadata.dl_meta.doc_items`)
- Wrapped format (`docling_json.texts`)
- Legacy format (`main_text` array)

## Requirements

- Modern browser with WebGL support
- Chrome/Edge 90+, Firefox 88+, Safari 14+

## Performance

- Recommended: Documents with < 5,000 elements
- Maximum: 10,000 elements
- File size limit: 100MB

## License

MIT

