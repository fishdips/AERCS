import { downloadEvidenceBlob, viewEvidenceBlob } from '../../features/evidence/api';

// The API authenticates with a cookie that is sent on XHR requests, but a plain <a href> to the
// API host is a top-level navigation that deployed browsers can send without that cookie, giving
// "401 Unauthorized". These helpers fetch the file with the signed-in session and hand the
// browser a blob instead.

export async function openEvidencePreview(evidenceId) {
  // Open the tab synchronously so popup blockers allow it, then point it at the file.
  const tab = window.open('', '_blank');
  try {
    const { data } = await viewEvidenceBlob(evidenceId);
    const objectUrl = URL.createObjectURL(data);
    if (tab) tab.location.href = objectUrl;
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (err) {
    if (tab) tab.close();
    throw new Error(err.response?.data?.error || 'Preview is not available.');
  }
}

export async function downloadEvidenceFile(evidenceId, fileName) {
  try {
    const { data } = await downloadEvidenceBlob(evidenceId);
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || 'evidence';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (err) {
    throw new Error(err.response?.data?.error || 'Failed to download evidence.');
  }
}
