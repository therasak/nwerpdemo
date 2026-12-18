import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { useReactToPrint } from "react-to-print";

import Constants from "@constants/api";
import type { RootState } from "@store/index";
import type { PurchaseShape } from "@models/purchase";
import { numberToWords } from "@utils/converters";
import useDateFormatter from "@hooks/useDateFormatter";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";

interface PageFormat {
    _id: string;
    moduleName: string;
    formatNo: string;
    formatDate: string;
    createdAt: string;
    isActive: boolean;
}

const OverviewPurchase: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const componentRef = useRef<HTMLDivElement>(null);

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector(
        (state: RootState) => state.systemSettings,
    );

    const [purchaseData, setPurchaseData] = useState<PurchaseShape>();
    const [loading, setLoading] = useState(false);
    const [pageFormat, setPageFormat] = useState<PageFormat>();

    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();

    useEffect(() => {
        if (id) fetchPurchase(id);
        fetchPageFormat();
    }, [id]);

    const fetchPurchase = async (purchaseId: string) => {
        try {
            setLoading(true);
            const res = await axios.get(
                `${Constants.GET_PURCHASE_DETAILS_URL}/${purchaseId}`,
                { headers: { Authorization: `Bearer ${token}` } },
            );
            setPurchaseData(res.data.data);
        } finally {
            setLoading(false);
        }
    };

    const fetchPageFormat = async () => {
        try {
            const res = await axios.get(
                `${Constants.GET_FORMAT_BY_MODULE_URL}/PURCHASE`,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setPageFormat(res.data.data);
        } catch (error) {
            console.error("Error fetching page format:", error);
        }
    };

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "Purchase Order",
        pageStyle: `
            @page { size: A4; margin: 10mm; font-weight: 600; }
            body { -webkit-print-color-adjust: exact; }
        `,
    });

    // Calculate tax summary
    const getTaxSummary = () => {
        if (!purchaseData?.items) return [];

        const taxMap = new Map();

        purchaseData.items.forEach(item => {
            if (item.taxBreakdown && Array.isArray(item.taxBreakdown)) {
                item.taxBreakdown.forEach(tax => {
                    const key = tax.taxName;
                    const currentAmount = taxMap.get(key) || 0;
                    taxMap.set(key, currentAmount + tax.amount);
                });
            }
        });

        return Array.from(taxMap.entries()).map(([name, amount]) => ({
            name,
            amount
        }));
    };

    const taxSummary = getTaxSummary();

    if (loading || !purchaseData) {
        return (
            <div className="flex justify-center items-center h-64">
                <LoaderSpinner />
            </div>
        );
    }

    return (
        <>
            {/* ACTION BUTTONS */}
            <div className="flex justify-end gap-2 mb-2">
                <button
                    onClick={handlePrint}
                    className="bg-purple-600 text-white px-3 py-1 rounded"
                >
                    Print / Save PDF
                </button>
                <button
                    onClick={() => navigate("/admin/purchases")}
                    className="bg-gray-200 px-3 py-1 rounded"
                >
                    Back
                </button>
            </div>

            {/* PRINT AREA - min height fills one A4 page (297mm - 2 x 10mm margin) so the footer sits at the bottom */}
            <div ref={componentRef} className="text-xs text-gray-900 flex flex-col min-h-[275mm]">
                {/* HEADER */}
                <div className=" border-gray-500">
                    <div className="grid grid-cols-4 border border-gray-500">
                        {/* COMPANY */}
                        <div className="p-2 border-r border-gray-500 flex gap-x-2 col-span-2">
                            <img
                                src={systemSettings?.company.siteLogo}
                                className="w-14 mb-2 h-10"
                            />
                            <div>
                                <p className="font-bold uppercase">{systemSettings?.company.companyName}</p>
                                <p>{systemSettings?.company.address} - {systemSettings?.company.pincode}</p>
                                {/* <p>State Name: {systemSettings?.company.state}</p> */}
                                <p>E-Mail: {systemSettings?.company.email}</p>
                            </div>
                        </div>

                        {/* PO INFO */}
                        <div className="border-r border-gray-500">
                            <p className="border-b border-gray-500 pl-1">
                                <p>Voucher No</p>
                                <b>{purchaseData.purchaseId ?? ''}</b>
                            </p>
                            {/* <p className="pl-1 border-b border-gray-500">
                                <p>Reference No</p>
                                <b>{purchaseData.purchaseId || "-"}</b>
                            </p> */}
                            <p className="pl-1 border-b border-gray-500">
                                <p>Delivery Date</p>
                                <b>{purchaseData.dueDate ? formatDate(purchaseData.dueDate, systemSettings?.dateFormat.format || 'd-m-Y') : "-"}</b>
                            </p>
                            <p className="pl-1">
                                <p>Dispatched Through</p>
                                <b>{purchaseData.dispatchedThrough || "-"}</b>
                            </p>
                        </div>

                        {/* PAYMENT */}
                        <div>
                            <p className="border-b border-gray-500 pl-1">
                                <p>Dated</p>
                                <b>{formatDate(purchaseData.purchaseDate, systemSettings?.dateFormat.format || 'd-m-Y')}</b>
                            </p>
                            <p className="pl-1 border-b border-gray-500">
                                <p>Mode / Terms of Payment</p>
                                <b>{purchaseData.termsOfPayment || "-"}</b>
                            </p>
                            <p className="pl-1">
                                <p>Destination</p>
                                <b>{purchaseData.destination ?? "-"}</b>
                            </p>
                        </div>
                    </div>
                </div>

                {/* BILL TO / SHIP TO */}
                <div className="grid grid-cols-2">
                    <div className="flex flex-col border-x border-gray-500">
                        <div className="p-2 border-b border-gray-500">
                            <p>Bill To</p>
                            <p className="font-bold uppercase">{systemSettings?.company.companyName}</p>
                            <p>{systemSettings?.company.address} - {systemSettings?.company.pincode}</p>
                            {/* <p>State Name: {systemSettings?.company.state}</p> */}
                            <p>E-Mail: {systemSettings?.company.email}</p>
                        </div>
                        <div className="p-2">
                            <p className="mb-1">Consignee (Ship to)</p>
                            <p className="font-bold uppercase">{systemSettings?.company.companyName}</p>
                            <p>{systemSettings?.company.address}</p>
                            <p>{systemSettings?.company.phone}</p>
                            {/* <p>GSTIN: {purchaseData.shipTo?.gstin}</p> */}
                        </div>
                    </div>
                    <div className="flex flex-col border-r border-gray-500">
                        <div className="p-2 border-b border-gray-500">
                            <p className="mb-1">Supplier (Ship from)</p>
                            <p className="font-bold uppercase">{purchaseData.billTo.supplier_name}</p>
                            {purchaseData.billTo.fc_id && <p>ID: {purchaseData.billTo.fc_id}</p> }
                            {purchaseData.billTo.supplier_address && <p>{purchaseData.billTo.supplier_address}</p> }
                            <p>Phone: +{purchaseData.billTo.supplier_phone}</p>
                            <p>Email: {purchaseData.billTo.supplier_email}</p>
                            {purchaseData.billTo.supplier_gst && <p>GSTIN: {purchaseData.billTo.supplier_gst}</p> }
                        </div>
                        <div className="p-2">
                            <p className="mb-1">Terms of Delivery</p>
                            <b>{purchaseData.termsOfDelivery ?? "-"}</b>
                        </div>
                    </div>
                </div>

                {/* ITEMS TABLE */}
                <table className="w-full border border-gray-500">
                    <thead>
                        <tr className="bg-gray-100 border-b border-gray-500">
                            <th className="border-r border-gray-500 p-1 w-10" align="left">SI No.</th>
                            <th className="border-r border-gray-500 p-2">Description of Goods</th>
                            <th className="border-r border-gray-500 p-2 text-right">Part No</th>
                            <th className="border-r border-gray-500 p-2 text-right">HSN Code</th>
                            <th className="border-r border-gray-500 p-2 text-right">Quantity</th>
                            <th className="border-r border-gray-500 p-2 text-right">Unit Per Price</th>
                            <th className="border-r border-gray-500 p-2 text-right">UOM</th>
                            <th className="p-2 text-right">Amount</th>
                        </tr>
                    </thead>
                    <tbody>
                        {purchaseData.items.map((item, i) => (
                            <tr key={i} className="border-b border-gray-500">
                                <td className="border-r border-gray-500 p-2">{i + 1}</td>
                                <td className="border-r border-gray-500 p-2">{item.name}</td>
                                <td className="border-r border-gray-500 p-2">{item.code}</td>
                                <td className="border-r border-gray-500 p-2">{item.hsn_number}</td>
                                <td className="border-r border-gray-500 p-2 text-right">{item.qty}</td>
                                <td className="border-r border-gray-500 p-2 text-right">{purchaseData?.currency?.symbol}{format(item.rate)}</td>
                                <td className="border-r border-gray-500 p-2 text-right">{item.unit}</td>
                                <td className="p-2 text-right">{purchaseData?.currency?.symbol}{format(item.amount)}</td>
                            </tr>
                        ))}

                        {Array.from({
                            length: Math.max(0, 5 - purchaseData.items.length),
                        }).map((_, i) => (
                            <tr key={`empty-${i}`}>
                                <td className="p-2" colSpan={8}>&nbsp;</td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {/* TAX BREAKDOWN AND TOTALS SECTION */}
                <div className="grid grid-cols-3 border-x border-gray-500">
                    {/* Left side - empty or additional info if needed */}
                    <div className="p-2">
                        {/* You can add any additional information here if needed */}
                    </div>
                    <div className="p-2 ">
                        {/* You can add any additional information here if needed */}
                    </div>

                    {/* Right side - Tax Breakdown and Totals */}
                    <table className="w-full">
                        <tbody className="border-b border-l border-gray-500">
                            {/* Subtotal */}
                            <tr className="border-b border-gray-300">
                                <td className="py-1 px-2 font-medium">Subtotal</td>
                                <td className="py-1 px-2 text-right">
                                    {purchaseData?.currency?.symbol}{format(purchaseData.taxableAmount || purchaseData.totalAmount)}
                                </td>
                            </tr>

                            {/* Amortization */}
                            <tr className="border-b border-gray-300">
                                <td className="py-1 px-2 text-gray-600">Amortization</td>
                                <td className="py-1 px-2 text-right text-gray-600">
                                    {purchaseData?.currency?.symbol}{format(purchaseData.amortization || 0)}
                                </td>
                            </tr>

                            {/* Freight */}
                            <tr className="border-b border-gray-300">
                                <td className="py-1 px-2 text-gray-600">Freight</td>
                                <td className="py-1 px-2 text-right text-gray-600">
                                    {purchaseData?.currency?.symbol}{format(purchaseData.freight || 0)}
                                </td>
                            </tr>

                            {/* Tax Breakdown */}
                            {taxSummary.length > 0 && taxSummary.map((tax, index) => (
                                <tr key={index} className="border-b border-gray-300">
                                    <td className="py-1 px-2 text-gray-600">{tax.name}</td>
                                    <td className="py-1 px-2 text-right text-gray-600">
                                        {purchaseData?.currency?.symbol}{format(tax.amount)}
                                    </td>
                                </tr>
                            ))}

                            {/* Total Tax */}
                            {purchaseData.totalTax > 0 && (
                                <tr className="border-b border-gray-300">
                                    <td className="py-1 px-2 font-medium">Total Tax</td>
                                    <td className="py-1 px-2 text-right">
                                        {purchaseData?.currency?.symbol}{format(purchaseData.totalTax)}
                                    </td>
                                </tr>
                            )}

                            {/* Discount */}
                            {purchaseData.totalDiscount > 0 && (
                                <tr className="border-b border-gray-300">
                                    <td className="py-1 px-2 font-medium">Discount</td>
                                    <td className="py-1 px-2 text-right text-red-600">
                                        - {purchaseData?.currency?.symbol}{format(purchaseData.totalDiscount)}
                                    </td>
                                </tr>
                            )}

                            {/* Grand Total */}
                            <tr className="font-bold">
                                <td className="py-1 px-2 text-base">Total</td>
                                <td className="py-1 px-2 text-right text-sm">
                                    {purchaseData?.currency?.symbol}{format(purchaseData.totalAmount)}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* AMOUNT IN WORDS */}
                <div className="border-x border-gray-500 p-2">
                    <i>Amount Chargeable (in words):</i>
                    <br />
                    <b>{purchaseData?.currency?.code} {numberToWords(Math.round(purchaseData.totalAmount))} Only</b>
                </div>

                {/* SPACER - pushes the footer to the bottom of the page */}
                <div className="grow min-h-34 border-x border-gray-500" />

                {/* FOOTER */}
                <div className="flex justify-between border-x border-b border-gray-500 pl-2">
                    <div className="text-xs">
                        <p className="underline">Declaration</p>
                        <p>Terms & Conditions</p>
                        <p className="font-bold">{purchaseData.termsAndCondition}</p>
                    </div>
                    <div className="text-center border-l border-t border-gray-500 pl-20 pr-2">
                        <p className="font-bold">for <span className='font-bold uppercase'>{systemSettings?.company.companyName}</span></p>
                        <p className="mt-3"></p>
                        <br />
                        <p className="text-xs text-right">Authorised Signatory</p>
                    </div>
                </div>

                <div className='border-b border-x text-[10px] font-bold'>
                    <p className='pl-2 py-0.5'>
                        FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                        {pageFormat?.formatDate
                            ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                            : ""}
                    </p>
                </div>

                <p className="text-xs text-center mt-2">This is a Computer Generated Document</p>
            </div>
        </>
    );
};

export default OverviewPurchase;