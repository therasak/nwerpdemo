import {numberToWords} from '@utils/converters';
import {stateCodeFromGstin, stateNameFromGstin} from '@utils/gstStates';
import type {InvoiceData} from '@models/invoice';
import {useSelector} from 'react-redux';
import type {RootState} from '@store/index';
import useDateFormatter from '@hooks/useDateFormatter';

type InvoiceDetailsProps = {
    invoiceData: InvoiceData,
    copyType?: string;
    ewayBillNumber?: string;
}

// Tally prints amounts with Indian digit grouping and four decimals.
const amountFormatter = new Intl.NumberFormat('en-IN', {minimumFractionDigits: 4, maximumFractionDigits: 4});
const quantityFormatter = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 3});

const amt = (value?: number | null) => amountFormatter.format(Number(value) || 0);
const qty = (value?: number | null) => quantityFormatter.format(Number(value) || 0);
const inWords = (value?: number | null) => `INR ${numberToWords(Math.round(Number(value) || 0))} Only`;

const pct = (value: number) => `${Number.isInteger(value) ? value : Number(value.toFixed(2))}%`;

// One label/value box of the top-right detail grid.
const Cell: React.FC<{label: string; value?: React.ReactNode; className?: string}> = ({label, value, className = ''}) => (
    <div className={`px-1 py-0.5 ${className}`}>
        <div className="leading-tight">{label}</div>
        <div className="font-bold leading-tight min-h-[12px]">{value || ' '}</div>
    </div>
);

// "Consignee (Ship to)" / "Buyer (Bill to)" blocks share one layout.
const PartyBlock: React.FC<{
    title: string;
    name?: string;
    lines: (string | undefined)[];
    gstin?: string;
    stateName?: string;
    className?: string;
}> = ({title, name, lines, gstin, stateName, className = ''}) => (
    <div className={`px-1 py-0.5 ${className}`}>
        <div className="leading-tight">{title}</div>
        <div className="font-bold text-[11px] leading-tight">{name}</div>
        {lines.filter(Boolean).map((line, index) => (
            <div key={index} className="leading-tight">{line}</div>
        ))}
        {gstin && (
            <div className="leading-tight">
                <span className="inline-block w-[88px]">GSTIN/UIN</span>: {gstin}
            </div>
        )}
        {(stateName || gstin) && (
            <div className="leading-tight">
                <span className="inline-block w-[88px]">State Name</span>
                : {stateName}{stateCodeFromGstin(gstin) ? `, Code : ${stateCodeFromGstin(gstin)}` : ''}
            </div>
        )}
    </div>
);

const InvoiceTemplateA: React.FC<InvoiceDetailsProps> = ({invoiceData, copyType, ewayBillNumber}) => {
    const {data: systemSettings} = useSelector((state: RootState) => state.systemSettings);
    const {formatDate} = useDateFormatter();
    const dateFormat = 'DD-MMM-YY';

    const company = systemSettings?.company;
    const billing = invoiceData.billTo?.billingAddress;
    const items = invoiceData.items ?? [];

    // Intra-state GST: each item's tax is split half CGST / half SGST, the same
    // way the e-way bill payload builder splits it on the backend.
    const totals = items.reduce(
        (acc, item) => {
            const taxable = Number(item.amount) || 0;
            const tax = Number(item.tax) || 0;
            acc.taxable += taxable;
            acc.qty += Number(item.qty) || 0;
            acc.cgst += tax / 2;
            acc.sgst += tax / 2;
            acc.totalTax += tax;
            return acc;
        },
        {taxable: 0, qty: 0, cgst: 0, sgst: 0, totalTax: 0}
    );

    // HSN summary rows — one line per HSN/SAC code and rate, as Tally groups them.
    const hsnSummary = Object.values(
        items.reduce((acc: Record<string, {hsn: string; taxable: number; rate: number; cgst: number; sgst: number}>, item) => {
            const taxable = Number(item.amount) || 0;
            const tax = Number(item.tax) || 0;
            const rate = taxable ? (tax / taxable) * 100 / 2 : 0;
            const hsn = item.hsn_number || '';
            const key = `${hsn}-${rate.toFixed(4)}`;

            if (!acc[key]) acc[key] = {hsn, taxable: 0, rate, cgst: 0, sgst: 0};
            acc[key].taxable += taxable;
            acc[key].cgst += tax / 2;
            acc[key].sgst += tax / 2;
            return acc;
        }, {})
    );

    const unit = items[0]?.unit || '';
    const hasTax = totals.totalTax > 0;
    const discount = Number(invoiceData.totalDiscount) || 0;

    return (
        <div
            className="bg-white text-black w-198 h-280 mx-auto my-5 p-2 flex flex-col text-[10px] leading-[1.35]"
            style={{fontFamily: 'Arial, Helvetica, sans-serif'}}
        >
            {/* Title */}
            <div className="relative mb-1">
                <div className="text-center font-bold text-[13px]">Tax Invoice</div>
                {copyType && <div className="absolute right-0 top-0 text-[10px]">{copyType}</div>}
            </div>

            <div className="border border-black flex-1 flex flex-col">
                {/* Seller / buyer details and invoice metadata */}
                <div className="flex border-b border-black">
                    {/* LEFT */}
                    <div className="w-1/2 border-r border-black flex flex-col">
                        <div className="flex gap-2 px-1 py-0.5 border-b border-black">
                            {company?.companyLogo && (
                                <img
                                    src={company.companyLogo}
                                    alt="Company Logo"
                                    className="w-[72px] h-[72px] object-contain border border-black shrink-0"
                                />
                            )}
                            <div>
                                <div className="font-bold text-[11px] leading-tight">{company?.companyName}</div>
                                <div className="leading-tight">{company?.address}</div>
                                <div className="leading-tight">GSTIN/UIN: {company?.gstin}</div>
                                <div className="leading-tight">
                                    State Name : {stateNameFromGstin(company?.gstin)}, Code : {stateCodeFromGstin(company?.gstin)}
                                </div>
                                <div className="leading-tight">E-Mail : {company?.email}</div>
                            </div>
                        </div>

                        <PartyBlock
                            className="border-b border-black flex-1"
                            title="Consignee (Ship to)"
                            name={billing?.name || invoiceData.billTo?.name}
                            lines={[
                                billing?.addressLine1,
                                billing?.addressLine2,
                                [billing?.city, billing?.state].filter(Boolean).join(', '),
                                billing?.pincode ? `${billing?.country || ''} ${billing.pincode}`.trim() : billing?.country
                            ]}
                            gstin={invoiceData.billTo?.gstin}
                            stateName={stateNameFromGstin(invoiceData.billTo?.gstin, billing?.state)}
                        />

                        <PartyBlock
                            className="flex-1"
                            title="Buyer (Bill to)"
                            name={billing?.name || invoiceData.billTo?.name}
                            lines={[
                                billing?.addressLine1,
                                billing?.addressLine2,
                                [billing?.city, billing?.state].filter(Boolean).join(', '),
                                billing?.pincode ? `${billing?.country || ''} ${billing.pincode}`.trim() : billing?.country
                            ]}
                            gstin={invoiceData.billTo?.gstin}
                            stateName={stateNameFromGstin(invoiceData.billTo?.gstin, billing?.state)}
                        />
                    </div>

                    {/* RIGHT */}
                    <div className="w-1/2 flex flex-col">
                        <div className="grid grid-cols-2 border-b border-black">
                            <div className="grid grid-cols-2 border-r border-black">
                                <Cell label="Invoice No." value={invoiceData.invoiceNumber} />
                                <Cell label="e-Way Bill No." value={ewayBillNumber} />
                            </div>
                            <Cell label="Dated" value={formatDate(invoiceData.invoiceDate, dateFormat)} />
                        </div>

                        <div className="grid grid-cols-2 border-b border-black">
                            <Cell className="border-r border-black" label="Delivery Note" value={invoiceData.deliveryNote} />
                            <Cell label="Mode/Terms of Payment" value={invoiceData.payment_method} />
                        </div>

                        <div className="grid grid-cols-2 border-b border-black">
                            <Cell className="border-r border-black" label="Reference No. & Date." value={invoiceData.referenceNo} />
                            <Cell label="Other References" value={invoiceData.saleOrder?.saleOrderNumber} />
                        </div>

                        <div className="grid grid-cols-2 border-b border-black">
                            <Cell className="border-r border-black" label="Buyer's Order No." value={invoiceData.buyersOrderNo} />
                            <Cell
                                label="Dated"
                                value={invoiceData.saleOrder?.saleOrderDate ? formatDate(invoiceData.saleOrder.saleOrderDate, dateFormat) : ''}
                            />
                        </div>

                        <div className="grid grid-cols-2 border-b border-black">
                            <Cell className="border-r border-black" label="Dispatch Doc No." value={invoiceData.dispatchDocNo} />
                            <Cell label="Delivery Note Date" />
                        </div>

                        <div className="grid grid-cols-2 border-b border-black">
                            <Cell className="border-r border-black" label="Dispatched through" value={invoiceData.dispatchThrough} />
                            <Cell label="Destination" value={billing?.city || billing?.state} />
                        </div>

                        <div className="px-1 py-0.5 flex-1">
                            <div className="leading-tight">Terms of Delivery</div>
                            <div className="font-bold leading-tight">{invoiceData.termsOfDelivery}</div>
                        </div>
                    </div>
                </div>

                {/* Items */}
                <div className="flex-1 flex flex-col">
                    <table className="w-full h-full border-collapse table-fixed">
                        <thead>
                            <tr className="align-top">
                                <th className="w-[5%] border-r border-b border-black px-1 py-0.5 font-normal text-center">Sl<br />No.</th>
                                <th className="w-[42%] border-r border-b border-black px-1 py-0.5 font-normal text-center">Description of Goods</th>
                                <th className="w-[11%] border-r border-b border-black px-1 py-0.5 font-normal text-center">HSN/SAC</th>
                                <th className="w-[11%] border-r border-b border-black px-1 py-0.5 font-normal text-center">Quantity</th>
                                <th className="w-[10%] border-r border-b border-black px-1 py-0.5 font-normal text-center">Rate</th>
                                <th className="w-[6%] border-r border-b border-black px-1 py-0.5 font-normal text-center">per</th>
                                <th className="w-[15%] border-b border-black px-1 py-0.5 font-normal text-center">Amount</th>
                            </tr>
                        </thead>

                        <tbody className="align-top">
                            {items.map((item, index) => (
                                <tr key={item.id}>
                                    <td className="border-r border-black px-1 text-center">{index + 1}</td>
                                    <td className="border-r border-black px-1 font-bold">
                                        {item.productId?.description || item.productId?.name || item.name}
                                    </td>
                                    <td className="border-r border-black px-1 text-center">{item.hsn_number}</td>
                                    <td className="border-r border-black px-1 text-right font-bold">{qty(item.qty)} {item.unit}</td>
                                    <td className="border-r border-black px-1 text-right">{amt(item.rate)}</td>
                                    <td className="border-r border-black px-1 text-center">{item.unit}</td>
                                    <td className="px-1 text-right font-bold">{amt(item.amount)}</td>
                                </tr>
                            ))}

                            {/* Tally leaves a gap before the tax lines */}
                            <tr className="h-3.5">
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td></td>
                            </tr>

                            {discount > 0 && (
                                <tr>
                                    <td className="border-r border-black"></td>
                                    <td className="border-r border-black px-1 text-right font-bold italic">Less : Discount</td>
                                    <td className="border-r border-black"></td>
                                    <td className="border-r border-black"></td>
                                    <td className="border-r border-black"></td>
                                    <td className="border-r border-black"></td>
                                    <td className="px-1 text-right font-bold">(-) {amt(discount)}</td>
                                </tr>
                            )}

                            {hasTax && (
                                <>
                                    <tr>
                                        <td className="border-r border-black"></td>
                                        <td className="border-r border-black px-1 text-right font-bold italic">CGST</td>
                                        <td className="border-r border-black"></td>
                                        <td className="border-r border-black"></td>
                                        <td className="border-r border-black"></td>
                                        <td className="border-r border-black"></td>
                                        <td className="px-1 text-right font-bold">{amt(totals.cgst)}</td>
                                    </tr>
                                    <tr>
                                        <td className="border-r border-black"></td>
                                        <td className="border-r border-black px-1 text-right font-bold italic">SGST</td>
                                        <td className="border-r border-black"></td>
                                        <td className="border-r border-black"></td>
                                        <td className="border-r border-black"></td>
                                        <td className="border-r border-black"></td>
                                        <td className="px-1 text-right font-bold">{amt(totals.sgst)}</td>
                                    </tr>
                                </>
                            )}

                            {/* Filler stretches so the total row sits at the bottom of the page */}
                            <tr className="h-full">
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td></td>
                            </tr>
                        </tbody>

                        <tfoot>
                            <tr className="border-t border-b border-black font-bold">
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black px-1 text-right">Total</td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black px-1 text-right">{qty(totals.qty)} {unit}</td>
                                <td className="border-r border-black"></td>
                                <td className="border-r border-black"></td>
                                <td className="px-1 text-right">₹ {amt(invoiceData.TotalAmount)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>

                {/* Amount in words */}
                <div className="px-1 py-0.5 border-b border-black">
                    <div className="flex justify-between">
                        <span>Amount Chargeable (in words)</span>
                        <span className="italic">E. &amp; O.E</span>
                    </div>
                    <div className="font-bold text-[11px]">{inWords(invoiceData.TotalAmount)}</div>
                </div>

                {/* HSN / tax summary */}
                <table className="w-full border-collapse table-fixed border-b border-black">
                    <thead>
                        <tr>
                            <th rowSpan={2} className="w-[34%] border-r border-b border-black px-1 font-normal">HSN/SAC</th>
                            <th rowSpan={2} className="w-[16%] border-r border-b border-black px-1 font-normal text-center">Taxable<br />Value</th>
                            <th colSpan={2} className="w-[16%] border-r border-b border-black px-1 font-normal text-center">CGST</th>
                            <th colSpan={2} className="w-[18%] border-r border-b border-black px-1 font-normal text-center">SGST/UTGST</th>
                            <th rowSpan={2} className="w-[16%] border-b border-black px-1 font-normal text-center">Total<br />Tax Amount</th>
                        </tr>
                        <tr>
                            <th className="w-[7%] border-r border-b border-black px-1 font-normal text-center">Rate</th>
                            <th className="w-[9%] border-r border-b border-black px-1 font-normal text-center">Amount</th>
                            <th className="w-[7%] border-r border-b border-black px-1 font-normal text-center">Rate</th>
                            <th className="w-[11%] border-r border-b border-black px-1 font-normal text-center">Amount</th>
                        </tr>
                    </thead>
                    <tbody>
                        {hsnSummary.map((row) => (
                            <tr key={`${row.hsn}-${row.rate}`}>
                                <td className="border-r border-black px-1">{row.hsn}</td>
                                <td className="border-r border-black px-1 text-right">{amt(row.taxable)}</td>
                                <td className="border-r border-black px-1 text-right">{pct(row.rate)}</td>
                                <td className="border-r border-black px-1 text-right">{amt(row.cgst)}</td>
                                <td className="border-r border-black px-1 text-right">{pct(row.rate)}</td>
                                <td className="border-r border-black px-1 text-right">{amt(row.sgst)}</td>
                                <td className="px-1 text-right">{amt(row.cgst + row.sgst)}</td>
                            </tr>
                        ))}
                        <tr className="font-bold">
                            <td className="border-r border-black px-1 text-right">Total</td>
                            <td className="border-r border-black px-1 text-right">{amt(totals.taxable)}</td>
                            <td className="border-r border-black px-1"></td>
                            <td className="border-r border-black px-1 text-right">{amt(totals.cgst)}</td>
                            <td className="border-r border-black px-1"></td>
                            <td className="border-r border-black px-1 text-right">{amt(totals.sgst)}</td>
                            <td className="px-1 text-right">{amt(totals.totalTax)}</td>
                        </tr>
                    </tbody>
                </table>

                {/* Tax amount in words */}
                <div className="px-1 py-0.5 border-b border-black">
                    Tax Amount (in words) : <span className="font-bold text-[11px]">{inWords(totals.totalTax)}</span>
                </div>

                {/* Bank details — min heights here and on the declaration keep the
                    items table from stretching over the whole page */}
                <div className="flex border-b border-black min-h-23">
                    <div className="w-1/2"></div>
                    <div className="w-1/2 px-1 py-0.5">
                        <div>Company's Bank Details</div>
                        <div>
                            <span className="inline-block w-[120px]">A/c Holder's Name</span>
                            : <span className="font-bold">{invoiceData.bank?.accountHoldername || company?.companyName}</span>
                        </div>
                        <div>
                            <span className="inline-block w-[120px]">Bank Name</span>
                            : <span className="font-bold">{invoiceData.bank?.bankName}</span>
                        </div>
                        <div>
                            <span className="inline-block w-[120px]">A/c No.</span>
                            : <span className="font-bold">{invoiceData.bank?.accountNumber}</span>
                        </div>
                        <div>
                            <span className="inline-block w-[120px]">Branch & IFS Code</span>
                            : <span className="font-bold">
                                {[invoiceData.bank?.branchName, invoiceData.bank?.IFSCCode].filter(Boolean).join(' & ')}
                            </span>
                        </div>
                        <div><span className="inline-block w-[120px]">SWIFT Code</span>:</div>
                    </div>
                </div>

                {/* Declaration & signature */}
                <div className="flex min-h-16">
                    <div className="w-1/2 px-1 py-0.5">
                        <div className="underline">Declaration</div>
                        <div>
                            We declare that this invoice shows the actual price of the goods
                            described and that all particulars are true and correct.
                        </div>
                    </div>
                    <div className="w-1/2 border-l border-black px-1 py-0.5 flex flex-col justify-between text-right">
                        <div className="font-bold">for {company?.companyName}</div>
                        {invoiceData.signature?.image && (
                            <img src={invoiceData.signature.image} alt="Signature" className="h-10 object-contain self-end" />
                        )}
                        <div>Authorised Signatory</div>
                    </div>
                </div>
            </div>

            <div className="text-center mt-1">This is a Computer Generated Invoice</div>
        </div>
    );
}

export default InvoiceTemplateA;
