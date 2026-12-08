(() => {
  for (const block of document.querySelectorAll('[data-email-fallback]')) {
    const address = block.querySelector('[data-email-address]');
    const button = block.querySelector('.email-fallback__copy');
    const status = block.querySelector('[role="status"]');

    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(address.textContent.trim());
        status.textContent = 'Адрес скопирован.';
      } catch {
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(address);
          selection.removeAllRanges();
          selection.addRange(range);
        }
        status.textContent = 'Скопируйте адрес вручную.';
      }
    });
    button.hidden = false;
  }
})();
