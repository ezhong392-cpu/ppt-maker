# PPT-Master COMMANDER [V17.7.1]

## Core Specification: Precision Rendering Restoration

### 1. Rendering Architecture (Decoupled & Layered)
- **Problem**: Legacy engine used exclusionary logic (`if-else`) which caused shape backgrounds to disappear when text was present.
- **Solution**: V17.7.1 implements **Sequential Layering**:
    1.  Render **SHAPE** (Fill + Line)
    2.  Render **TEXT** (Overlay)
- **Benefit**: 100% visual parity for labels, buttons, and decorative boxes.

### 2. Harvesting Protocol (Universal & Deep)
- **Protocol**: `[V17.7.1_HARVEST]`
- **Scope**: Targeted capture of ALL nodes within `.slide-canvas`.
- **Logic**: Automatically assigns `[AUTO-ID-XXXX]` to anonymous nodes.
- **Text Retrieval**: Uses childNode iteration to capture text even when nested in spans or bold tags.

### 3. Physical Mapping
- **Canvas Resolution**: 1920x1080px (Main Frame)
- **PPTX Dimension**: 13.333 x 7.5 inches
- **Coordinate System**: Absolute Physical Mapping (APM) - Zero drift.

### 4. Style Enforcement
- **Color**: Strict HEX/RGBA parsing with alpha-to-transparency mapping.
- **Typography**: 40pt+ for Headlines, 18-24pt for Body.

---
*Updated: 2026-04-08 | Registry: V17.7.1 CLEAN RESET*
