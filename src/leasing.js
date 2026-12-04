// Leasing page: the inquiry form, and smooth in-page links.
import { wireLeadForm } from './leads.js';

wireLeadForm(document.getElementById('leaseForm'), {
  route: 'Leasing',
  subject: (d) => `Hilltop District — leasing inquiry: ${d.company || d.name}${d.use ? ` (${d.use})` : ''}`,
  okText: 'Thank you. Your leasing inquiry has been sent. We will be in touch.',
});
document.getElementById('year').textContent = new Date().getFullYear();
