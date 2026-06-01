/**
 * SVG Path 幾何與曲線轉換工具 (Arc to Cubic Curves)
 */

function arcToCubicCurves(x1, y1, rx, ry, angle, largeArcFlag, sweepFlag, x2, y2) {
    if (rx === 0 || ry === 0) {
        return [{ code: 'L', x: x2, y: y2 }];
    }
    
    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    
    const dx2 = (x1 - x2) / 2;
    const dy2 = (y1 - y2) / 2;
    const x1p = cos * dx2 + sin * dy2;
    const y1p = -sin * dx2 + cos * dy2;
    
    let rxSq = rx * rx;
    let rySq = ry * ry;
    const x1pSq = x1p * x1p;
    const y1pSq = y1p * y1p;
    
    const radiiCheck = x1pSq / rxSq + y1pSq / rySq;
    if (radiiCheck > 1) {
        rx *= Math.sqrt(radiiCheck);
        ry *= Math.sqrt(radiiCheck);
        rxSq = rx * rx;
        rySq = ry * ry;
    }
    
    const sign = largeArcFlag === sweepFlag ? -1 : 1;
    const sq = ((rxSq * rySq) - (rxSq * y1pSq) - (rySq * x1pSq)) / ((rxSq * y1pSq) + (rySq * x1pSq));
    const coef = sign * Math.sqrt(Math.max(0, sq));
    const cxp = coef * ((rx * y1p) / ry);
    const cyp = coef * -((ry * x1p) / rx);
    
    const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
    const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
    
    const ux = (x1p - cxp) / rx;
    const uy = (y1p - cyp) / ry;
    const vx = (-x1p - cxp) / rx;
    const vy = (-y1p - cyp) / ry;
    
    const angleBetween = (uX, uY, vX, vY) => {
        const dot = uX * vX + uY * vY;
        const len = Math.sqrt(uX * uX + uY * uY) * Math.sqrt(vX * vX + vY * vY);
        let ang = Math.acos(Math.max(-1, Math.min(1, dot / len)));
        if (uX * vY - uY * vX < 0) ang = -ang;
        return ang;
    };
    
    const theta1 = angleBetween(1, 0, ux, uy);
    let dTheta = angleBetween(ux, uy, vx, vy);
    
    if (sweepFlag === 0 && dTheta > 0) dTheta -= 2 * Math.PI;
    if (sweepFlag === 1 && dTheta < 0) dTheta += 2 * Math.PI;
    
    const segments = Math.ceil(Math.abs(dTheta) / (Math.PI / 2));
    const curves = [];
    
    for (let s = 0; s < segments; s++) {
        const startTheta = theta1 + (s * dTheta) / segments;
        const endTheta = theta1 + ((s + 1) * dTheta) / segments;
        
        const alpha = Math.sin(endTheta - startTheta) * 
                      (Math.sqrt(4 + 3 * Math.tan((endTheta - startTheta) / 2) * Math.tan((endTheta - startTheta) / 2)) - 1) / 3;
        
        const cosStart = Math.cos(startTheta);
        const sinStart = Math.sin(startTheta);
        const cosEnd = Math.cos(endTheta);
        const sinEnd = Math.sin(endTheta);
        
        const p1x = rx * cosStart;
        const p1y = ry * sinStart;
        const p2x = rx * cosEnd;
        const p2y = ry * sinEnd;
        
        const q1x = p1x - alpha * rx * sinStart;
        const q1y = p1y + alpha * ry * cosStart;
        const q2x = p2x + alpha * rx * sinEnd;
        const q2y = p2y - alpha * ry * cosEnd;
        
        const rotateAndTranslate = (px, py) => ({
            x: cos * px - sin * py + cx,
            y: sin * px + cos * py + cy
        });
        
        const cp1 = rotateAndTranslate(q1x, q1y);
        const cp2 = rotateAndTranslate(q2x, q2y);
        const ep = rotateAndTranslate(p2x, p2y);
        
        curves.push({
            code: 'C',
            x1: cp1.x,
            y1: cp1.y,
            x2: cp2.x,
            y2: cp2.y,
            x: ep.x,
            y: ep.y
        });
    }
    return curves;
}

module.exports = {
    arcToCubicCurves
};
