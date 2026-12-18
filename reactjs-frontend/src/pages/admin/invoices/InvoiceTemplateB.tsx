import styled from 'styled-components';
import { numberToWords } from '@utils/converters';
import type { InvoiceData } from '@models/invoice';
import { useSelector } from 'react-redux';
import type { RootState } from '@store/index';
import { useCurrencyFormatter } from '@hooks/useCurrencyFormatter';
import useDateFormatter from '@hooks/useDateFormatter';

type InvoiceDetailsProps = {
    invoiceData: InvoiceData
    ewayBillNumber?: string;
}
const InvoiceTemplateB: React.FC<InvoiceDetailsProps> = ({ invoiceData, ewayBillNumber }) => {
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const { format } = useCurrencyFormatter();
    const { formatDate } = useDateFormatter();
    const InvoiceWrapper = styled.div`
    p{
      font-size: 12px;
      font-weight: 500;
    }
  `;

    return (
        <InvoiceWrapper className="bg-white pl-12 pr-12 font-sans text-gray-950 max-w-5xl mx-auto my-4">

            {/* Header Section */}
            <header className="pb-2 border-b border-gray-200">
                {/* Row 1: Logo + Title */}
                <div className="flex justify-between items-center">
                    <img
                        src={systemSettings?.company.siteLogo}
                        alt="Company Logo"
                        className="w-32 h-auto"
                    />
                    <h1 className="text-xl font-bold text-gray-950">TAX INVOICE</h1>
                </div>

                {/* Row 2: Original + Date/Invoice */}
                <div className="flex justify-between items-center mt-2 text-sm text-gray-600">
                    <p className="text-xs">Original For Recipient</p>
                    <div className="flex items-center gap-4">
                        <p>Date: {formatDate(invoiceData?.invoiceDate, systemSettings?.dateFormat.format ?? 'DD-MM-YYYY')}</p>
                        <p>
                            Invoice No: {invoiceData?.invoiceNumber}
                        </p>
                        <p>e-Way Bill No: {ewayBillNumber || '-'}</p>
                    </div>
                </div>
            </header>

            {/* Company Details */}
            <section className="mt-2 border-b border-gray-200 pb-2">
                <div>
                    <h2 className="font-bold text-purple-600 mb-2">{systemSettings?.company.companyName}</h2>
                    <p className="text-sm text-gray-600">Address: {systemSettings?.company.address}</p>
                    <p className="text-sm text-gray-600">Mobile: {systemSettings?.company.phone}</p>
                </div>
            </section>

            {/* Billing Information Section */}
            <section className="flex justify-between mt-2">
                <div className="w-2/5">
                    <h2 className="font-bold text-purple-600 mb-2">Invoice To :</h2>
                    <p className="font-semibold capitalize">{invoiceData?.billTo.name}</p>
                    <p className="text-sm text-gray-600">{invoiceData?.billTo?.billingAddress?.addressLine1}</p>
                    <p className="text-sm text-gray-600">{invoiceData?.billTo?.billingAddress?.city}, {invoiceData?.billTo?.billingAddress?.state}, {invoiceData?.billTo?.billingAddress?.country}</p>
                    <p className="text-sm text-gray-600">{invoiceData?.billTo?.email}</p>
                    <p className="text-sm text-gray-600">{invoiceData?.billTo.phone}</p>
                </div>
                <div className="w-2/5">
                    <h2 className="font-bold text-purple-600 mb-2">Pay To :</h2>
                    <p className="font-semibold">{invoiceData?.billFrom.name}</p>
                    <p className="text-sm text-gray-600">{invoiceData?.billFrom.address}</p>
                    <p className="text-sm text-gray-600">{invoiceData?.billFrom.email}</p>
                    <p className="text-sm text-gray-600">{invoiceData?.billFrom.phone}</p>
                </div>
            </section>

            {/* Items Table */}
            <section className="mt-4">
                <table className="w-full text-left">
                    <thead className="bg-gray-50">
                        <tr className="border-b border-gray-200">
                            <th className="p-3 text-sm font-semibold text-gray-600">#</th>
                            <th className="p-3 text-sm font-semibold text-gray-600">Item</th>
                            <th className="p-3 text-sm font-semibold text-gray-600 text-right">Qty</th>
                            <th className="p-3 text-sm font-semibold text-gray-600 text-right">Price</th>
                            <th className="p-3 text-sm font-semibold text-gray-600 text-right">Discount</th>
                            <th className="p-3 text-sm font-semibold text-gray-600 text-right">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {invoiceData && invoiceData.items.map((item, index) => (
                            <tr key={item.id} className="border-b border-gray-200">
                                <td className="p-3">{index + 1}</td>
                                <td className="p-3 font-medium">{item.name}</td>
                                <td className="p-3 text-right">{item.qty}</td>
                                <td className="p-3 text-right">{format(item.rate)}</td>
                                <td className="p-3 text-right">{format(item.discount)}</td>
                                <td className="p-3 text-right font-medium">{format(item.amount)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </section>

            {/* Totals Section */}
            <section className="flex justify-end mt-2">
                <div className="w-full max-w-xs">
                    <div className="flex justify-between text-sm text-gray-600 py-2">
                        <span className='font-bold'>Sub Total</span>
                        <span className='font-semibold'>{format(invoiceData?.taxableAmount || 0)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-gray-600 py-2">
                        <span className='font-bold'>Tax</span>
                        <span className='font-semibold'>{format(invoiceData?.vat || 0)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-gray-600 py-2">
                        <span className='font-bold'>Discount</span>
                        <span className='font-semibold'>{format(invoiceData?.totalDiscount || 0)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-lg py-3">
                        <span className='font-bold'>Total</span>
                        <span className='font-semibold'>{format(invoiceData?.TotalAmount || 0)}</span>
                    </div>
                </div>
            </section>

            {/* Amount in words and Summary */}
            <section className="mt-4 pt-2 border-t border-gray-200">
                <p className="text-sm text-gray-600">Total Items / Qty : {invoiceData?.items.length} / {invoiceData?.items.reduce((sum, item) => sum + item.qty, 0)}</p>
                <p className="text-sm mt-2">
                    <span className="font-semibold">Total amount ( in words) : </span>
                    {numberToWords(invoiceData?.TotalAmount || 0)}
                </p>
            </section>

            {/* Footer: Bank Details & Signature */}
            <footer className="mt-2 pt-2 flex justify-between border-t border-gray-200">
                <div>
                    <h3 className="font-semibold mb-2">Payment Info</h3>
                    <p className="text-sm text-gray-600">Payment Status : {invoiceData.status}</p>
                    <p className="text-sm text-gray-600">Amount : {format(invoiceData.TotalAmount)}</p>
                </div>
                <div className="text-center">
                    <p className="text-sm mb-4">For Manager</p>
                    <img src={invoiceData?.signature?.image ?? ''} alt="Signature" className="w-40 h-auto" />
                </div>
            </footer>

            {/* Terms and Conditions */}
            <section className="mt-4">
                <h3 className="font-semibold mb-2">Terms & Conditions :</h3>
                <ol className="list-decimal list-inside text-xs text-gray-600 space-y-1">
                    <li>{invoiceData?.termsAndCondition}</li>
                </ol>
            </section>

            <div className="mt-2 text-center text-sm text-gray-500">
                <p>Thanks for your Business</p>
            </div>

        </InvoiceWrapper>
    );
}

export default InvoiceTemplateB;