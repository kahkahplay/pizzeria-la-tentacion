// Generador puro de PDF 1.4 A4 (1 página) con imagen JPEG centrada (sin librerías externas).
(function (global) {
  function crearPdfConJpeg(jpegBytes, imgW, imgH) {
    const enc = new TextEncoder();
    const pageW = 595.28, pageH = 841.89; // A4 en puntos
    const margen = 36;
    const maxW = pageW - margen * 2, maxH = pageH - margen * 2;
    const escala = Math.min(maxW / imgW, maxH / imgH);
    const drawW = +(imgW * escala).toFixed(2), drawH = +(imgH * escala).toFixed(2);
    const x = +((pageW - drawW) / 2).toFixed(2), y = +((pageH - drawH) / 2).toFixed(2);

    const contenido = `q\n${drawW} 0 0 ${drawH} ${x} ${y} cm\n/Im0 Do\nQ\n`;
    const contenidoBytes = enc.encode(contenido);

    const partes = [];
    let offset = 0;
    const offsets = [0];
    const pushBytes = b => { partes.push(b); offset += b.length; };
    const pushStr = s => pushBytes(enc.encode(s));
    const inicioObj = n => { offsets[n] = offset; pushStr(`${n} 0 obj\n`); };

    pushStr("%PDF-1.4\n%\u00FF\u00FF\u00FF\u00FF\n");
    inicioObj(1); pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    inicioObj(2); pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
    inicioObj(3); pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
    inicioObj(4);
    pushStr(`<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
    pushBytes(jpegBytes);
    pushStr("\nendstream\nendobj\n");
    inicioObj(5);
    pushStr(`<< /Length ${contenidoBytes.length} >>\nstream\n`);
    pushBytes(contenidoBytes);
    pushStr("endstream\nendobj\n");

    const xrefPos = offset;
    pushStr("xref\n0 6\n0000000000 65535 f \n");
    for (let i = 1; i <= 5; i++) pushStr(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
    pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

    const out = new Uint8Array(offset);
    let pos = 0;
    for (const p of partes) { out.set(p, pos); pos += p.length; }
    return out;
  }

  function dataUrlABytes(dataUrl) {
    const b64 = String(dataUrl || "").split(",")[1] || "";
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  global.PdfQr = { crearPdfConJpeg, dataUrlABytes };
})(window);
