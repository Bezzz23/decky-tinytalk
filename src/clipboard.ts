// Some Steam builds restrict async clipboard writes. Supply the copy event
// directly, without mounting or focusing any temporary input.
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    let written = false;
    function copy(event: ClipboardEvent) {
      if (!event.clipboardData) return;
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
      event.stopImmediatePropagation();
      written = true;
    }
    document.addEventListener("copy", copy, true);
    try {
      return document.execCommand("copy") && written;
    } catch {
      return false;
    } finally {
      document.removeEventListener("copy", copy, true);
    }
  }
}
