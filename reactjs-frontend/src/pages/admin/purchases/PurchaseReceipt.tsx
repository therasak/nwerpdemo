import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import axios from "axios";
import { useReactToPrint } from "react-to-print";

import Constants from "@constants/api";
import type { RootState } from "@store/index";
import type { PurchaseShape } from "@models/purchase";
import { numberToWords } from "@utils/converters";
import useDateFormatter from "@hooks/useDateFormatter";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import LoaderSpinner from "@components/admin/LoaderSpinner";

const PurchaseReceipt: React.FC = () => {
    const { id } = useParams();
    // const navigate = useNavigate();
    const componentRef = useRef<HTMLDivElement>(null);

    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector(
        (state: RootState) => state.systemSettings,
    );

    const [purchaseData, setPurchaseData] = useState<PurchaseShape>();
    const [loading, setLoading] = useState(false);

    const { formatDate } = useDateFormatter();
    const { format } = useCurrencyFormatter();

    useEffect(() => {
        if (id) fetchPurchase(id);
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

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: "Purchase Order",
        pageStyle: `
            @page { size: A4; margin: 10mm; font-weight: 600; }
            body { -webkit-print-color-adjust: exact; }
        `,
    });

    if (loading || !purchaseData) {
        return (
            <div className="flex justify-center items-center h-64">
                <LoaderSpinner />
            </div>
        );
    }

  return (
    <div className="max-w-6xl mx-auto my-10">
        {/* ACTION BUTTONS */}
        <div className="flex justify-end gap-2 mb-2">
            <button
                onClick={handlePrint}
                className="bg-purple-600 text-white px-3 py-1 rounded"
            >
                Print / Save PDF
            </button>
            {/* <button
                onClick={() => navigate("/admin/purchases")}
                className="bg-gray-200 px-3 py-1 rounded"
            >
                Back
            </button> */}
        </div>

        {/* PRINT AREA */}
        <div ref={componentRef} className="text-sm text-gray-900">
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
                            <p>Invoice To</p>
                            <p className="font-bold uppercase">{systemSettings?.company.companyName}</p>
                            <p>{systemSettings?.company.address} - {systemSettings?.company.pincode}</p>
                            {/* <p>State Name: {systemSettings?.company.state}</p> */}
                            <p>E-Mail: {systemSettings?.company.email}</p>
                        </div>
                    </div>

                    {/* PO INFO */}
                    <div className="border-r border-gray-500">
                        <p className="border-b border-gray-500 pl-1">
                            <p>Voucher No.</p>
                            <b>{purchaseData.purchaseId}</b>
                        </p>
                        <p className="pl-1 border-b border-gray-500">
                            <p>Reference No.</p> 
                            <b>{purchaseData.purchaseId ?? "-"}</b> {/* referenceNo is already there */}
                        </p>
                        <p className="pl-1">
                            <p>Dispatched Through</p> 
                            <b>{purchaseData.dispatchedThrough ?? "-"}</b> {/* referenceNo is already there */}
                        </p>
                    </div>

                    {/* PAYMENT */}
                    <div>
                        <p className="border-b border-gray-500 pl-1">
                            <p>Dated.</p> 
                            <b>{formatDate(purchaseData.createdAt, systemSettings?.dateFormat.format || 'd-m-Y')}</b>
                        </p>
                        <p className="pl-1 border-b border-gray-500">
                            <p>Mode / Terms of Payment</p>
                            <b>{purchaseData.termsOfPayment ?? "-"}</b>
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
                        <p className="mb-1">Consignee (Ship to)</p>
                        <p className="font-bold uppercase">{systemSettings?.company.companyName}</p>
                        <p>{systemSettings?.company.address}</p>
                        <p>{systemSettings?.company.phone}</p>
                        {/* <p>GSTIN: {purchaseData.shipTo?.gstin}</p> */}
                    </div>
                    <div className="p-2">
                        <p className="mb-1">Supplier (Bill from)</p>
                        <p className="font-bold uppercase">{purchaseData.billTo.supplier_name}</p>
                        <p>ID: {purchaseData.billTo.fc_id}</p>
                        <p>{purchaseData.billTo.supplier_address}</p>
                        <p>Phone: +{purchaseData.billTo.supplier_phone}</p>
                        <p>{purchaseData.billTo.supplier_email}</p>
                        {/* <p>GSTIN: {purchaseData.billTo.gstin}</p> */}
                    </div>
                </div>
                <div className="p-2 border-r border-gray-500">
                    <p className="mb-1">Terms of Delivery</p>
                    <b>{purchaseData.termsOfDelivery ?? "-"}</b>
                </div>
            </div>

            {/* ITEMS TABLE */}
            <table className="w-full border border-gray-500">
                <thead>
                    <tr className="bg-gray-100 border-b border-gray-500">
                    <th className="border-r border-gray-500 p-1 w-10" align="left">SI No.</th>
                    <th className="border-r border-gray-500 p-2">Description of Goods</th>
                    <th className="border-r border-gray-500 p-2">Due on</th>
                    <th className="border-r border-gray-500 p-2 text-right">Quantity</th>
                    <th className="border-r border-gray-500 p-2 text-right">Rate</th>
                    <th className="border-r border-gray-500 p-2 text-right">Per</th>
                    <th className="p-2 text-right">Amount</th>
                    </tr>
                </thead>
                <tbody>
                    {purchaseData.items.map((item, i) => (
                        <tr key={i} className="border-b border-gray-500">
                            <td className="border-r border-gray-500 p-2">{i + 1}</td>
                            <td className="border-r border-gray-500 p-2">{item.name}</td>
                            <td className="border-r border-gray-500 p-2 text-right">{formatDate(purchaseData.dueDate, systemSettings?.dateFormat.format || 'd-m-Y')}</td>
                            <td className="border-r border-gray-500 p-2 text-right">{item.qty} {item.unit}</td>
                            <td className="border-r border-gray-500 p-2 text-right">{format(item.rate)}</td>
                            <td className="border-r border-gray-500 p-2 text-right">{item.unit}</td>
                            <td className="p-2 text-right">{format(item.amount)}</td>
                        </tr>
                    ))}
                </tbody>
                <tfoot>
                    <tr className="border-t border-gray-500">
                        <td colSpan={2} className="p-2 border-r border-gray-500 text-right">
                            Total
                        </td>
                        <td className="p-2 border-r border-gray-500 text-right"></td>
                        <td className="p-2 border-r border-gray-500 text-right"></td>
                        <td className="p-2 border-r border-gray-500 text-right"></td>
                        <td className="p-2 border-r border-gray-500 text-right"></td>
                        <td className="p-2 text-right font-bold">
                            {format(purchaseData.totalAmount)}
                        </td>
                    </tr>
                </tfoot>
            </table>

            {/* AMOUNT IN WORDS */}
            <div className="border-x border-gray-500 p-2">
                <i>Amount Chargeable (in words):</i>
                <br />
                <b>{numberToWords(purchaseData.totalAmount)} Only</b>
            </div>

            {/* FOOTER */}
            <div className="flex justify-between border-x border-b border-gray-500 pl-2 pt-36">
                <div className="text-xs">
                    <p className="underline">Declaration</p>
                    <p>Terms & Conditions</p>
                    <p className="font-bold">{purchaseData.termsAndCondition}</p>
                </div>
                <div className="text-center border-l border-t border-gray-500 pl-20 pr-2">
                    <p className="font-bold">for <span className='font-bold uppercase'>{systemSettings?.company.companyName}</span></p>
                    <img
                        src={purchaseData.signature?.image}
                        className="w-32 mx-auto mt-2"
                    />
                    <br />
                    <p className="text-xs text-right">Authorised Signatory</p>
                </div>
            </div>

                <p className="text-xs text-center mt-2">This is a Computer Generated Document</p>
        </div>
    </div>
  );
};

export default PurchaseReceipt;