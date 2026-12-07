(() => {
  'use strict';
  window.araSharePhoto = (encoded, name, url) => {
    const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    const file = new File([bytes], name, {type: 'image/png'});
    const data = {files: [file], title: 'Ara Sokak Atölyesi', text: `Benim Japonya'daki dükkanım! ${url}`};
    const download = () => {
      const address = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = address;
      anchor.download = name;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(address), 15000);
    };
    if (navigator.share && navigator.canShare?.(data)) {
      navigator.share(data).catch(error => { if (error.name !== 'AbortError') download(); });
      return 'Paylaşım menüsü açılıyor.';
    }
    download();
    return 'PNG indirmeye hazır.';
  };
})();
