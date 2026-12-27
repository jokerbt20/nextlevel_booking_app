import { apiRequest } from './client'

// The owner's payroll (Admin only). The server does all the arithmetic: which
// birthdays the basic salary covers, the day rates, and bruto from neto.

/** A month's payslips, what they come to, and who has none yet. */
export const getPayroll = (year, month) => apiRequest('/admin/staff/payroll', { params: { year, month } })

/** Draws a payslip for everyone who has none. Safe to repeat. */
export const generatePayroll = (year, month) =>
  apiRequest('/admin/staff/payroll/generate', { method: 'POST', params: { year, month } })

/** Writes the wages into the month's bills. Repeating it corrects rather than adds. */
export const postPayroll = (year, month) =>
  apiRequest('/admin/staff/payroll/post-to-expenses', { method: 'POST', params: { year, month } })

export const createPayslip = (body) => apiRequest('/admin/staff/payroll', { method: 'POST', body })
export const updatePayslip = (id, body) => apiRequest(`/admin/staff/payroll/${id}`, { method: 'PATCH', body })
export const deletePayslip = (id) => apiRequest(`/admin/staff/payroll/${id}`, { method: 'DELETE' })

/** Paying also puts the wage in the month's bills. */
export const setPayslipPaid = (id, isPaid) =>
  apiRequest(`/admin/staff/payroll/${id}/paid`, { method: 'PATCH', body: { isPaid, paidOn: null } })

// A line is a bonus or a deduction. Both calls return the whole payslip.
export const addPayslipLine = (id, body) => apiRequest(`/admin/staff/payroll/${id}/lines`, { method: 'POST', body })
export const deletePayslipLine = (lineId) => apiRequest(`/admin/staff/payroll/lines/${lineId}`, { method: 'DELETE' })
