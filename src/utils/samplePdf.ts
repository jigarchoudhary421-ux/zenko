// Generates a genuine, valid single-page PDF 1.4 binary in the browser
// so users can test real PDF-to-handwritten-notes conversion immediately.

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function createSampleLecturePdfBase64(): { fileName: string; base64: string } {
  const lines = [
    'Lecture 4: Thermodynamics, Entropy & Free Energy',
    '1. The Second Law of Thermodynamics',
    'In any spontaneous natural process, the total entropy of an isolated',
    'system always increases over time (Delta S_universe >= 0).',
    'Entropy (S) measures how dispersed energy is across available microstates.',
    'Boltzmann Formula: S = k_B * ln(W), where W is microstate multiplicity.',
    '',
    '2. Gibbs Free Energy (G) and Spontaneity',
    'Chemists predict reaction direction at constant temperature and pressure',
    'using Gibbs Free Energy: Delta G = Delta H - T * Delta S.',
    '- When Delta G < 0: reaction is exergonic and spontaneous forward.',
    '- When Delta G > 0: reaction is endergonic and needs external energy.',
    '- When Delta G = 0: the system has reached dynamic equilibrium.',
    '',
    '3. Enthalpy-Entropy Tradeoff',
    'Endothermic reactions (Delta H > 0) can still happen spontaneously at high',
    'temperatures if the entropy gain (T * Delta S) outweighs the heat absorbed.',
    'Example: Ice melting at room temperature absorbs heat yet increases disorder.',
  ];

  const textOps = lines
    .map((line, i) => {
      const y = 740 - i * 24;
      const fontSize = i === 0 ? 15 : 11;
      return `BT /F1 ${fontSize} Tf 54 ${y} Td (${escapePdfText(line)}) Tj ET`;
    })
    .join('\n');

  const streamContent = `${textOps}\n`;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}endstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const bytes = new TextEncoder().encode(pdf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return {
    fileName: 'Thermodynamics_Entropy_Lecture.pdf',
    base64: btoa(binary),
  };
}
