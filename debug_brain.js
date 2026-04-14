const Capacitor = require('./core/OOXML_Capacitor');
const style = 'background: rgba(255, 255, 255, 0.03); border-radius: 20px; border: 1px dashed #7C3AED;';
console.log('Style:', style);
console.log('Is Too Complex?', Capacitor.isTooComplex(style, 'rect'));
