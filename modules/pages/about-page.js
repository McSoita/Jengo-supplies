import { bindFirstSearchBar } from '../shared/search.js';

function bindContactForm() {
  const form = document.getElementById('contact-form-wrap');
  const button = document.getElementById('contact-submit');
  const feedback = document.getElementById('contact-feedback');
  const success = document.getElementById('submit-success');

  if (!form || !button || !success) {
    return;
  }

  const requiredFields = [
    document.getElementById('c-name'),
    document.getElementById('c-phone'),
    document.getElementById('c-type'),
    document.getElementById('c-message')
  ];

  requiredFields.forEach((field) => {
    if (!field) {
      return;
    }

    field.addEventListener('input', () => {
      field.style.borderColor = '';
      field.setAttribute('aria-invalid', 'false');
      if (feedback) {
        feedback.style.display = 'none';
        feedback.textContent = '';
      }
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    let firstInvalidField = null;

    requiredFields.forEach((field) => {
      const hasValue = Boolean(String(field?.value || '').trim());
      if (!field) {
        return;
      }

      field.style.borderColor = hasValue ? '' : 'var(--clay)';
      field.setAttribute('aria-invalid', hasValue ? 'false' : 'true');

      if (!hasValue && !firstInvalidField) {
        firstInvalidField = field;
      }
    });

    if (firstInvalidField) {
      if (feedback) {
        feedback.style.display = 'block';
        feedback.textContent = 'Please complete the required fields before sending your message.';
      }
      firstInvalidField.focus();
      return;
    }

    if (feedback) {
      feedback.style.display = 'none';
      feedback.textContent = '';
    }

    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Sending...';

    window.setTimeout(() => {
      document
        .querySelectorAll('.contact-form .form-group, .contact-form h3, .contact-form .form-row, .contact-form .sr-only, .contact-form #contact-feedback')
        .forEach((element) => {
          element.style.display = 'none';
        });
      button.style.display = 'none';
      success.style.display = 'block';
      success.focus();
    }, 1200);
  });
}

function bindSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const target = document.querySelector(link.getAttribute('href'));
      if (!target) {
        return;
      }

      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function initReveal() {
  if (!('IntersectionObserver' in window)) {
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
      }
    });
  }, { threshold: 0.1 });

  document
    .querySelectorAll('.value-card, .how-step, .team-card, .zone-item, .hero-stat-card')
    .forEach((element) => {
      element.style.opacity = '0';
      element.style.transform = 'translateY(20px)';
      element.style.transition = 'opacity .5s ease, transform .5s ease';
      observer.observe(element);
    });
}

document.addEventListener('DOMContentLoaded', () => {
  bindFirstSearchBar();
  bindContactForm();
  bindSmoothScroll();
  initReveal();
  if (window.CartManager?.updateCounter) {
    window.CartManager.updateCounter();
  }
});
