(() => {
  const root = document.documentElement;
  function showPalette() {
    const theme = root.dataset.familyDark === 'true' ? 'dark' : 'light';
    const palette = root.dataset.familyCb === 'true' ? 'cb' : 'standard';
    for (const image of document.querySelectorAll('[data-landing-art]')) {
      image.src = 'assets/landing/' + image.dataset.landingArt + '-' + theme + '-' + palette + '.svg';
    }
  }
  new MutationObserver(showPalette).observe(root, {attributes: true, attributeFilter: ['data-family-dark','data-family-cb']});
  showPalette();
})();
