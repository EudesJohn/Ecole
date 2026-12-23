export async function generateQRDataUrl(text) {
  const QRCode = await import('qrcode');
  const library = QRCode.default || QRCode;
  return library.toDataURL(text, {
    width: 120,
    margin: 1,
    color: { dark: '#1e3a8a', light: '#ffffff' },
  });
}

export async function downloadBulletin(props) {
  const [{ pdf }, { default: SecureBulletin }, { createElement }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('../components/SecureBulletin'),
    import('react'),
  ]);
  const blob = await pdf(createElement(SecureBulletin, props)).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const reference = props.student.matricule.replace(/[^\p{L}\p{N}_-]+/gu, '_');
  link.download = `Bulletin_${reference}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
