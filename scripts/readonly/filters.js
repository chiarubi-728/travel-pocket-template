for (const page of document.querySelectorAll('[data-page]')) {
  const menus = [...page.querySelectorAll('[data-filter]')];
  for (const menu of menus) {
    menu.parentElement.hidden = false;
    menu.onchange = () => {
      const cards = [...page.querySelectorAll('article')];
      for (const card of cards) {
        card.hidden = menus.some(m => m.value && !card.dataset[m.dataset.filter].split('、').includes(m.value));
      }
      page.querySelector('[data-empty]').hidden = cards.some(c => !c.hidden);
    };
  }
}
