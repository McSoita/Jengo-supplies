function handleCartAction(e) {
  const btn = e.target.closest('button');
  if (!btn) return;

  const item = btn.closest('.cart-item');
  if (!item) return;
  
  const id = parseInt(item.dataset.id);
  const variant = item.dataset.variant;

  if (btn.matches('.remove-item')) {
    item.classList.add('removing');
    setTimeout(() => handleCartRemove(id, variant), 350);
  } else if (btn.matches('.save-later')) {
    const name = item.querySelector('.item-name').textContent;
    handleCartRemove(id, variant);
    showToast(name.substring(0,30) + '... saved for later!');
  } else if (btn.matches('.qty-btn')) {
    const dir = parseInt(btn.dataset.dir);
    handleQtyChange(dir, id, variant);
  }
}

function handleQtyInput(e) {
  if (!e.target.matches('.qty-display')) return;
  
  let newQty = parseInt(e.target.value);
  if (newQty < 1) {
    newQty = 1;
    e.target.value = 1;
  }
  
  const item = e.target.closest('.cart-item');
  const id = parseInt(item.dataset.id);
  const variant = item.dataset.variant;
  handleQtyChange(newQty, id, variant);
}

// Make globally accessible
window.handleCartAction = handleCartAction;
window.handleQtyInput = handleQtyInput;
