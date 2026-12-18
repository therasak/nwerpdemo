const PaymentMode = require('@models/PaymentMode');

// Payment mode for the bank entries the system posts itself (opening balance, added amounts).
// Payment modes are user-managed, so a "bank" one may not exist: create it then, like the voucher mode.
const getBankPaymentMode = async (session) => {
  let paymentMode = await PaymentMode.findOne({
    $or: [{ slug: 'bank' }, { name: { $regex: /^bank$/i } }]
  }).session(session);

  if (!paymentMode) {
    [paymentMode] = await PaymentMode.create([{ name: 'Bank', slug: 'bank' }], { session });
  }

  return paymentMode;
};

module.exports = getBankPaymentMode;
