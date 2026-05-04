export function bindSearchBar(input, button, destination = 'products.html') {
  if (!input || !button) {
    return;
  }

  const runSearch = () => {
    const query = String(input.value || '').trim();
    window.location.href = query
      ? `${destination}?q=${encodeURIComponent(query)}`
      : destination;
  };

  if (button.dataset.bound !== 'true') {
    button.dataset.bound = 'true';
    button.addEventListener('click', (event) => {
      event.preventDefault();
      runSearch();
    });
  }

  if (input.dataset.bound !== 'true') {
    input.dataset.bound = 'true';
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        runSearch();
      }
    });
  }
}

export function bindFirstSearchBar(root = document, destination = 'products.html') {
  const searchBar = root.querySelector('.search-bar');
  if (!searchBar) {
    return;
  }

  bindSearchBar(
    searchBar.querySelector('input'),
    searchBar.querySelector('.search-btn'),
    destination
  );
}
