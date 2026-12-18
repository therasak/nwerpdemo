import styled from 'styled-components';
import {numberToWords} from '@utils/converters';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import type {QuotationDetail} from '@models/quotation';
import {useCurrencyFormatter} from '@hooks/useCurrencyFormatter';
import useDateFormatter from '@hooks/useDateFormatter';

type InvoiceDetailsProps = {
    quotationDeta: QuotationDetail
}
const QuotationTemplate: React.FC<InvoiceDetailsProps> = ({quotationDeta}) => {
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const {format} = useCurrencyFormatter();
    const {formatDate} = useDateFormatter();
    const InvoiceWrapper = styled.div`
    p{
      font-size: 12px;
      font-weight: 500;
    }
  `;

    // Filter items that have BOM or Workflow data
    // const itemsWithBomWorkflow = quotationDeta.items.filter(
    //     item => item.bom_details || item.work_flow_details
    // );

    return (
        <InvoiceWrapper className="bg-white pl-12 pr-12 font-sans text-gray-950 max-w-5xl mx-auto my-8">

            {/* Header Section */}
            <header className="pb-2 border-b border-gray-200">
                {/* Row 1: Logo + Title */}
                <div className="flex justify-between items-center">
                    <img
                        src={systemSettings?.company.siteLogo}
                        alt="Company Logo"
                        className="w-40 h-auto"
                    />
                    <h1 className="text-xl font-bold text-gray-950">QUOTATION</h1>
                </div>

                {/* Row 2: Original + Date/Invoice */}
                <div className="flex justify-between items-center mt-2 text-sm text-gray-600">
                    <p className="text-xs">Original For Recipient</p>
                    <div className="flex items-center gap-4">
                        <p>Date: {formatDate(quotationDeta.quotationDate, systemSettings?.dateFormat.format ?? 'DD-MM-YYYY')}</p>
                        <p>
                            Quotation No: {quotationDeta?.quotationId}
                        </p>
                    </div>
                </div>
            </header>


            {/* Billing Information Section */}
            <section className="flex justify-between mt-2">
                <div className="w-2/5">
                    <h2 className="font-bold text-purple-600 mb-2">Bill To :</h2>
                    <p className="font-semibold">{quotationDeta?.billTo.name}</p>
                    <p className="text-sm text-gray-600">{quotationDeta?.billTo?.billingAddress?.addressLine1}</p>
                    <p className="text-sm text-gray-600">{quotationDeta?.billTo?.billingAddress?.city}, {quotationDeta?.billTo?.billingAddress?.state}, {quotationDeta?.billTo?.billingAddress?.country}</p>
                    <p className="text-sm text-gray-600">{quotationDeta?.billTo?.email}</p>
                    <p className="text-sm text-gray-600">{quotationDeta?.billTo.phone}</p>
                </div>
                <div className="w-2/5">
                    <h2 className="font-bold text-purple-600 mb-2">Pay To :</h2>
                    <p className="font-semibold">{quotationDeta?.billFrom.name}</p>
                    <p className="text-sm text-gray-600">{quotationDeta?.billFrom.address}</p>
                    <p className="text-sm text-gray-600">{quotationDeta?.billFrom.email}</p>
                    <p className="text-sm text-gray-600">{quotationDeta?.billFrom.phone}</p>
                </div>
                <div className="text-right">
                    <h2 className="font-bold text-purple-600 mb-2">{systemSettings?.company.companyName}</h2>
                    <p className="text-sm text-gray-600">Address: {systemSettings?.company.address}</p>
                    <p className="text-sm text-gray-600">Mobile: {systemSettings?.company.phone}</p>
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
                        {quotationDeta && quotationDeta.items.map((item, index) => (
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
                        <span className='font-semibold'>{format(quotationDeta?.taxableAmount || 0)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-gray-600 py-2">
                        <span className='font-bold'>Tax</span>
                        <span className='font-semibold'>{format(quotationDeta?.vat || 0)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-gray-600 py-2">
                        <span className='font-bold'>Discount</span>
                        <span className='font-semibold'>{format(quotationDeta?.totalDiscount || 0)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-lg py-3">
                        <span className='font-bold'>Total</span>
                        <span className='font-semibold'>{format(quotationDeta?.TotalAmount || 0)}</span>
                    </div>
                </div>
            </section>

            {/* BOM and Workflow Section - Added after Total */}
            {/* {itemsWithBomWorkflow.lejngth > 0 && (
                <section className="mt-6 pt-4 border-t border-gray-200">
                    <h3 className="font-bold text-lg text-gray-950 mb-3">Bill of Materials & Workflow Details</h3>

                    {itemsWithBomWorkflow.map((item, itemIndex) => {
                        const bomRows = item.bom_details?.raw_materials?.length || 0;
                        const workflowRows = item.work_flow_details?.process_steps?.length || 0;
                        const maxRows = Math.max(bomRows, workflowRows);

                        if (maxRows === 0) return null;

                        return (
                            <div key={item.id || itemIndex} className="mb-4  rounded p-3">
                                <h4 className="font-semibold text-md mb-2">
                                    Product: {item.name}
                                    {item.bom_details && (
                                        <span className="text-sm text-gray-600 ml-2">
                                        </span>
                                    )}
                                </h4>

                                <table className="w-full border-gray-300 text-sm">
                                    <thead>
                                        <tr className="bg-gray-100">
                                            <th className="border border-gray-300 p-2 text-left">BOM Materials</th>
                                            <th className="border border-gray-300 p-2 text-left">Workflow Process</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {Array.from({length: maxRows}).map((_, rowIndex) => (
                                            <tr key={rowIndex} className="border-b">
                                                <td className="border border-gray-300 p-2 align-top">
                                                    {rowIndex < bomRows && item.bom_details?.raw_materials[rowIndex] ? (
                                                        <div>
                                                            <div className="font-medium">
                                                                {item.bom_details.raw_materials[rowIndex].material_details?.name || 'N/A'}
                                                            </div>
                                                            <div className="text-xs text-gray-600">
                                                                Code: {item.bom_details.raw_materials[rowIndex].material_details?.code || 'N/A'} |
                                                                Qty: {item.bom_details.raw_materials[rowIndex].quantity}
                                                            </div>
                                                            {item.bom_details.raw_materials[rowIndex].supplier_details && (
                                                                <div className="text-xs text-gray-500 mt-1">
                                                                    Supplier: {item.bom_details.raw_materials[rowIndex].supplier_details.name}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="text-center text-gray-400">—</div>
                                                    )}
                                                </td>

                                                <td className="border border-gray-300 p-2 align-top">
                                                    {rowIndex < workflowRows && item.work_flow_details?.process_steps[rowIndex] ? (
                                                        <div className="font-medium">
                                                            {item.work_flow_details.process_steps[rowIndex].step}
                                                        </div>
                                                    ) : (
                                                        <div className="text-center text-gray-400">—</div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        );
                    })}
                </section>
            )} */}

            {/* Amount in words and Summary */}
            <section className="mt-2 pt-2 border-t border-gray-200">
                <p className="text-sm text-gray-600">Total Items / Qty : {quotationDeta?.items.length} / {quotationDeta?.items.reduce((sum, item) => sum + item.qty, 0)}</p>
                <p className="text-sm mt-2">
                    <span className="font-semibold">Total amount ( in words) : </span>
                    {numberToWords(quotationDeta?.TotalAmount || 0)}
                </p>
            </section>

            {/* Footer: Bank Details & Signature */}
            <footer className="mt-2 pt-2 flex justify-between border-t border-gray-200">
                <div>
                    <h3 className="font-semibold mb-2">Bank Details</h3>
                    <p className="text-sm text-gray-600">Bank : {quotationDeta?.bank?.bankName}</p>
                    <p className="text-sm text-gray-600">Account # : {quotationDeta?.bank?.accountNumber}</p>
                    <p className="text-sm text-gray-600">IFSC : {quotationDeta?.bank?.IFSCCode}</p>
                    <p className="text-sm text-gray-600">BRANCH : {quotationDeta?.bank?.branchName}</p>
                </div>
                <div className="text-center">
                    <p className="text-sm mb-4">For Manager</p>
                    {/* <img src={quotationDeta?.signature?.image ?? ''} alt="Signature" className="w-40 h-auto" /> */}
                </div>
            </footer>

            {/* Terms and Conditions */}
            <section className="mt-2">
                <h3 className="font-semibold mb-2">Terms & Conditions :</h3>
                <ol className="list-decimal list-inside text-xs text-gray-600 space-y-1">
                    <li>{quotationDeta?.termsAndCondition}</li>
                </ol>
            </section>

            <div className="mt-2Ema text-center text-sm text-gray-500">
                <p>Thanks for your Business</p>
            </div>

        </InvoiceWrapper>
    );
}

export default QuotationTemplate;