import type { FC } from "react";
import { useEffect, useState } from "react";
import type { RootState } from "@store/index";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import Constants from "@constants/api";
import { useCurrencyFormatter } from "@hooks/useCurrencyFormatter";
import { useParams } from "react-router-dom";
import { ActionMenu } from "@components/admin/ActionMenu";
import { CheckCircle2, XCircle } from "lucide-react";

interface GrnDetail {
    grnId: string;
    grnNumber: string;
    breakdownId?: string;
}

interface Row {
    woDate: string;
    productId: string;
    partDescription: string;
    partNumber: string;
    customerId: string;
    customerName: string;
    mrinId: string;
    shopOrderNo: string;
    uom: string;
    requiredQty: number;
    issueQty: number;
    price: number;
    totalValue: number;
    grnNo: string;
    grnDetails: GrnDetail[];
    wipQty: number;
    wipProductId: string;
    issueDate: string;
    remarks: string;
    operatorCode: string;

    // Search/display inputs
    searchInput: string;
    customerSearchInput: string;
    mrinSearchInput: string;

    status?: 'pending' | 'completed' | 'scrapped';
    isScrapped?: boolean;
}

interface ProductAvailability {
    materialId: string;
    name: string;
    requiredQty: number;
    availableQty: number;
    shortage: number;
    status: "INSUFFICIENT" | "SUFFICIENT";
}

interface QuantityLog {
    _id: string;
    previousQty: number;
    newQty: number;
    changedQty: number;
    mrinId: string;
    note: string;
    timestamp: string;
}

interface GrnInventory {
    _id: string;
    productId: string;
    grnId: {
        _id: string;
        grnNumber: string;
        grnDate: string;
    };
    breakdownId?: string;
    openingQty: number;
    availableQty: number;
    note?: string;
    traceability?: string;
    createdAt: string;
    updatedAt: string;
    quantityLogs: QuantityLog[];
    issuedQty?: number;
}

interface WipData {
    _id: string;
    wip: number;
    lastGrn: {
        _id: string;
        grnNumber: string;
        breakdownId?: string;
    };
    breakdownId?: string;
}

const EditStoreEIN: FC = () => {
    const navigate = useNavigate();
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const { format } = useCurrencyFormatter();
    const { id } = useParams();

    const [productAvailability, _setProductAvailability] = useState<ProductAvailability[]>([]);
    const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
    const [requiredQty, setRequiredQty] = useState<number>(0);
    const [isGrnModelOpen, setIsGrnModelOpen] = useState<boolean>(false);
    const [grnInventoryData, setGrnInventoryData] = useState<GrnInventory[]>([]);
    const [wipData, setWipData] = useState<WipData | null>(null);
    const [isWipCovering, setIsWipCovering] = useState<boolean>(false);
    const [totalAvailableQty, setTotalAvailableQty] = useState<number>(0);
    const [isGrnLoading, setIsGrnLoading] = useState<boolean>(false);
    const [processingRow, setProcessingRow] = useState<number | null>(null);

    const [rows, setRows] = useState<Row[]>([
        {
            woDate: "",
            productId: "",
            partDescription: "",
            partNumber: "",
            customerId: "",
            customerName: "",
            mrinId: "",
            shopOrderNo: "",
            uom: "",
            requiredQty: 0,
            issueQty: 0,
            price: 0,
            totalValue: 0,
            grnNo: "",
            grnDetails: [],
            wipQty: 0,
            wipProductId: "",
            issueDate: new Date().toISOString().split("T")[0],
            remarks: "",
            operatorCode: "",
            searchInput: "",
            customerSearchInput: "",
            mrinSearchInput: ""
        }
    ]);
    const [einDate, setEinDate] = useState(new Date().toISOString().split("T")[0]);
    const [einNumber, setEinNumber] = useState("");

    const fetchEIN = async () => {
        try {
            const response = await axios.get(
                `${Constants.FETCH_EXCESS_ISSUE_DETAILS_URL}/${id}`,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            const ein = response.data.data;
            setEinDate(ein.einDate ? ein.einDate.split("T")[0] : "");
            setEinNumber(ein.einNumber || "");

            const formattedRows: Row[] = ein.items.map((item: any) => ({
                ...item,
                woDate: item.woDate ? new Date(item.woDate).toISOString().split("T")[0] : "",
                grnDetails: item.grnDetails || [],
                wipQty: item.wipQty ?? 0,
                wipProductId: item.wipProductId ?? "",
                searchInput: item.partDescription || "",
                customerSearchInput: item.customerName || "",
                mrinSearchInput: item.shopOrderNo || "",
                issueDate: item.issueDate ? new Date(item.issueDate).toISOString().split("T")[0] : "",
                status: item.status || 'pending',
                isScrapped: item.isScrapped || false
            }));

            setRows(formattedRows);
        } catch (error) {
            console.error("Error fetching EIN:", error);
        }
    };

    useEffect(() => {
        if (id) fetchEIN();
    }, [id]);

    // Keep totalAvailableQty in sync with modal data
    useEffect(() => {
        const total = grnInventoryData.reduce((sum, item) => sum + (item.availableQty || 0), 0);
        setTotalAvailableQty(total);
    }, [grnInventoryData]);

    const handleChange = (index: number, field: keyof Row, value: string | number) => {
        const updated = [...rows];
        (updated[index] as any)[field] = value;

        if (field === "requiredQty" || field === "price") {
            const qty = field === "requiredQty" ? Number(value) : updated[index].requiredQty;
            const price = field === "price" ? Number(value) : updated[index].price;
            updated[index].totalValue = qty * price;
        }

        setRows(updated);
    };

    // const handleSave = async () => {
    //     const isValid = rows.every(
    //         row => row.productId && row.customerId && row.issueQty && row.mrinId && row.requiredQty > 0
    //     );

    //     if (!isValid) {
    //         toast.error("Please fill product, customer, MRIN and issue quantity");
    //         return;
    //     }

    //     const payload = {
    //         einNumber,
    //         einDate,
    //         items: rows.map(row => ({
    //             productId: row.productId,
    //             issueQty: row.issueQty,
    //             grnNo: row.grnNo,
    //             grnDetails: row.grnDetails,
    //             wipQty: row.wipQty,
    //             wipProductId: row.wipProductId,
    //             issueDate: row.issueDate,
    //             remarks: row.remarks,
    //             operatorCode: row.operatorCode
    //         }))
    //     };

    //     try {
    //         await axios.put(
    //             `${Constants.UPDATE_STORE_EIN}/${id}`,
    //             payload,
    //             { headers: { Authorization: `Bearer ${token}` } }
    //         );
    //         toast.success("Excess Issue Updated Successfully!");
    //         navigate("/admin/store");
    //     } catch (error) {
    //         console.error(error);
    //         toast.error("Failed to save excess issue");
    //     }
    // };

    const handleCancel = () => navigate("/admin/store");

    const handleGetInventoryLog = async (rowIndex: number, productId: string, required: number) => {
        setSelectedRowIndex(rowIndex);
        setRequiredQty(required);
        setIsGrnModelOpen(true);
        setIsGrnLoading(true);
        setGrnInventoryData([]);
        setWipData(null);
        setIsWipCovering(false);

        try {
            const response = await axios.get(
                `${Constants.GET_INVENTORYLOG_WITH_GRN_EXCESS_URL}/${productId}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                }
            );

            // Backend shape: response.data.data.inventoryLogData + response.data.data.wipData
            const payload = response?.data?.data;
            const inventoryLogData: GrnInventory[] = payload?.inventoryLogData || [];
            const wip: WipData | null = payload?.wipData || null;

            setWipData(wip);

            // If WIP covers the full required qty, lock all GRN rows
            const wipCoversRequired = wip ? wip.wip >= required : false;
            setIsWipCovering(wipCoversRequired);

            // Attach local issuedQty = 0 UI state to each record
            setGrnInventoryData(inventoryLogData.map(item => ({ ...item, issuedQty: 0 })));
        } catch (err) {
            console.error("Error while getting Inventory Log", err);
            toast.error("Failed to load GRN inventory");
        } finally {
            setIsGrnLoading(false);
        }
    };

    // GRN issued qty input (FIFO, capped to requiredQty & availableQty)
    const handleGrnInputChange = (index: number, value: number) => {
        setGrnInventoryData(prev => {
            const capped = Math.max(0, value || 0);

            return prev.map((item, i) => i === index ? { ...item, issuedQty: capped } : item);
        });
    };

    // write selected GRN data back into the row
    const handleConfirmGrnSelection = () => {
        if (selectedRowIndex === null) return;

        const updated = [...rows];

        if (isWipCovering && wipData) {
            // WIP fully covers required qty
            updated[selectedRowIndex] = {
                ...updated[selectedRowIndex],
                issueQty: updated[selectedRowIndex].requiredQty,
                grnNo: wipData.lastGrn.grnNumber,
                grnDetails: [{
                    grnId: wipData.lastGrn._id,
                    grnNumber: wipData.lastGrn.grnNumber,
                    breakdownId: wipData.breakdownId
                }],
                wipQty: wipData.wip,
                wipProductId: updated[selectedRowIndex].productId,
                issueDate: new Date().toISOString().split("T")[0]
            };
        } else {
            const selectedGrns = grnInventoryData.filter(item => (item.issuedQty || 0) > 0);
            const totalGrnIssuedQty = selectedGrns.reduce((sum, item) => sum + (item.issuedQty || 0), 0);

            const wipQty = wipData?.wip ?? 0;
            const hasPartialWip = wipData !== null && wipQty > 0 && !isWipCovering;

            const wipGrnDetail: GrnDetail | null =
                hasPartialWip && wipData
                    ? {
                        grnId: wipData.lastGrn._id,
                        grnNumber: wipData.lastGrn.grnNumber,
                        breakdownId: wipData.breakdownId
                    }
                    : null;

            const grnDetailsArray: GrnDetail[] = [
                ...(wipGrnDetail ? [wipGrnDetail] : []),
                ...selectedGrns.map(item => ({
                    grnId: item.grnId?._id,
                    grnNumber: item.grnId?.grnNumber,
                    breakdownId: item.breakdownId,
                    issuedQty: item.issuedQty
                }))
            ];

            const grnNumbersString = grnDetailsArray.map(d => d.grnNumber).filter(Boolean).join(", ");
            const totalIssuedQty = (hasPartialWip ? wipQty : 0) + totalGrnIssuedQty;

            updated[selectedRowIndex] = {
                ...updated[selectedRowIndex],
                issueQty: totalIssuedQty,
                grnNo: grnNumbersString,
                grnDetails: grnDetailsArray,
                wipQty: hasPartialWip ? wipQty : 0,
                wipProductId: hasPartialWip ? updated[selectedRowIndex].productId : "",
                issueDate: new Date().toISOString().split("T")[0]
            };
        }

        setRows(updated);

        // Reset modal
        setIsGrnModelOpen(false);
        setSelectedRowIndex(null);
        setGrnInventoryData([]);
        setWipData(null);
        setIsWipCovering(false);
    };

    const handleMakePurchaseOrder = () => {
        const filteredMaterials = productAvailability.filter(item => item.shortage > 0);
        sessionStorage.setItem("insufficientMaterials", JSON.stringify(filteredMaterials));
        window.open("/admin/purchase-orders/new", "_blank");
    };

    const handleAccept = async (row: Row, index: number) => {
        if (!row.grnDetails?.length && !row.wipQty) {
            toast.error("Please select GRN/Issued Qty first");
            return;
        }

        setProcessingRow(index);

        try {
            const payload = {
                einId: id,
                productId: row.productId,
                issueQty: row.issueQty,
                issueDate: row.issueDate,
                grnNo: row.grnNo,
                grnDetails: row.grnDetails,
                wipQty: row.wipQty,
                wipProductId: row.wipProductId,
                einNumber: einNumber,
                itemIndex: index,
                remarks: row.remarks,
                operatorCode: row.operatorCode,
            };

            const response = await axios.post(
                `${Constants.ACCEPT_EIN_ITEM_URL}`,
                payload,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            if (response.data.success) {
                toast.success("Item accepted successfully!");

                // Update the row to mark as completed
                const updatedRows = [...rows];
                updatedRows[index] = {
                    ...updatedRows[index],
                    status: "completed"
                };
                setRows(updatedRows);
            }
        } catch (error: any) {
            console.error("Error accepting item:", error);
            toast.error(error.response?.data?.message || "Failed to accept item");
        } finally {
            setProcessingRow(null);
        }
    };

    const handleScrap = async (row: Row, index: number) => {
        setProcessingRow(index);

        try {
            const payload = {
                einId: id,
                productId: row.productId,
                itemIndex: index,
                isScrapped: true
            };

            const response = await axios.post(
                `${Constants.SCRAP_EIN_ITEM_URL}`,
                payload,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            if (response.data.success) {
                toast.success("Item marked as scrapped!");

                // Update the row to mark as scrapped
                const updatedRows = [...rows];
                updatedRows[index] = {
                    ...updatedRows[index],
                    isScrapped: true,
                    status: "scrapped"
                };
                setRows(updatedRows);
            }
        } catch (error: any) {
            console.error("Error scrapping item:", error);
            toast.error(error.response?.data?.message || "Failed to scrap item");
        } finally {
            setProcessingRow(null);
        }
    };

    const actions = (index: number) => [
        {
            label: "Accept",
            icon: <CheckCircle2 size={14} />,
            onClick: (row: Row) => handleAccept(row, index),
            disabled: rows[index]?.status === "completed" || rows[index]?.status === "scrapped"
        },
        {
            label: "Scrap",
            icon: <XCircle size={14} />,
            onClick: (row: Row) => handleScrap(row, index),
            disabled: rows[index]?.status === "completed" || rows[index]?.status === "scrapped"
        }
    ];

    return (
        <div className="space-y-4">
            <div className="border border-collapse">
                {/* Header */}
                <div className="flex justify-between items-center">
                    <div>
                        {systemSettings?.company.siteLogo && (
                            <img src={systemSettings.company.siteLogo} alt="Company Logo" className="w-44 h-auto" />
                        )}
                    </div>

                    <h1 className="text-xl font-bold">EXCESS ISSUE NOTE</h1>

                    <div className="border-l text-sm">
                        <div className="p-2">
                            <label className="font-semibold">EIN NO: </label>
                            <input value={einNumber} readOnly className="px-2 focus:outline-0" />
                        </div>
                        <div className="p-2 border-t">
                            <label className="font-semibold">DATE: </label>
                            <input
                                type="date"
                                value={einDate}
                                readOnly
                                className="px-2 focus:outline-0 uppercase"
                            />
                        </div>
                    </div>
                </div>

                <div className="border-t">&nbsp;</div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full border text-[10px]">
                        <thead className="bg-gray-100">
                            <tr className="uppercase text-center">
                                <td className="border font-bold p-2">#</td>
                                <td className="border font-bold p-2 w-14">W/O Date</td>
                                <td className="border font-bold p-2 w-36">Part Description</td>
                                <td className="border font-bold p-2 w-28">Part Number</td>
                                <td className="border font-bold p-2 w-28">Customer Name</td>
                                <td className="border font-bold p-2">Shop Order</td>
                                <td className="border font-bold p-2">UOM</td>
                                <td className="border font-bold p-2">Required Qty</td>
                                <td className="border font-bold p-2">Issued Qty</td>
                                <td className="border font-bold p-2">Price</td>
                                <td className="border font-bold p-2">Total Value</td>
                                <td className="border font-bold p-2">GRN No</td>
                                <td className="border font-bold p-2">Issue Date</td>
                                <td className="border font-bold p-2">Remarks</td>
                                <td className="border font-bold p-2">Operator Code</td>
                                <td className="border font-bold p-2">Choose GRN</td>
                                <td className="border font-bold p-2">Status</td>
                                <td className="border font-bold p-2">Action</td>
                            </tr>
                        </thead>

                        <tbody className="text-xs">
                            {rows.map((row, index) => (
                                <tr key={index}>
                                    <td className="border p-2 text-center">{index + 1}</td>

                                    <td className="border">
                                        <input
                                            type="date"
                                            value={row.woDate}
                                            readOnly
                                            className="p-2 focus:outline-0 w-full bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.searchInput}
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.partNumber}
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.customerSearchInput}
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.mrinSearchInput}
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.uom}
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.requiredQty}
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            type="number"
                                            value={row.issueQty}
                                            readOnly
                                            className="w-full p-2 focus:outline-0"
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            type="number"
                                            value={row.price}
                                            readOnly
                                            className="w-full p-2 focus:outline-0 bg-gray-50"
                                            step="any"
                                        />
                                    </td>

                                    <td className="border text-center font-semibold">
                                        {format(row.totalValue)}
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.grnNo}
                                            readOnly
                                            className={`w-full p-2 focus:outline-0 bg-gray-50 ${row.grnDetails?.length ? "bg-blue-50" : ""}`}
                                            title={row.grnDetails?.map(d => d.grnNumber).join(", ")}
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            type="date"
                                            value={row.issueDate}
                                            onChange={(e) => handleChange(index, "issueDate", e.target.value)}
                                            className="w-full p-2 focus:outline-0 uppercase"
                                            disabled={row.status === "completed"}
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.remarks}
                                            onChange={(e) => handleChange(index, "remarks", e.target.value)}
                                            className="w-full p-2 focus:outline-0"
                                            disabled={row.status === "completed"}
                                        />
                                    </td>

                                    <td className="border">
                                        <input
                                            value={row.operatorCode}
                                            onChange={(e) => handleChange(index, "operatorCode", e.target.value)}
                                            className="w-full p-2 focus:outline-0"
                                            disabled={row.status === "completed"}
                                        />
                                    </td>

                                    <td className="border text-center">
                                        <button
                                            className={`p-1 text-white font-bold rounded transition-colors ${row.status === "completed"
                                                ? "bg-gray-400 cursor-not-allowed!"
                                                : "bg-green-600 hover:bg-green-700 cursor-pointe!"
                                                }`}
                                            onClick={() =>
                                                handleGetInventoryLog(index, row.productId, row.requiredQty)
                                            }
                                            disabled={row.status === "completed"}
                                        >
                                            Check
                                        </button>
                                    </td>

                                    <td className="border p-2 text-center">
                                        {row.status === "completed" && row.isScrapped == false && (
                                            <span className="text-green-600 font-semibold">Accepted</span>
                                        )}
                                        {row.status === "completed" && row.isScrapped == true && (
                                            <span className="text-red-600 font-semibold">Scrapped</span>
                                        )}
                                        {!row.status && (
                                            <span className="text-gray-400">Pending</span>
                                        )}
                                    </td>

                                    <td className="px-3 py-1 text-center" align="center">
                                        <ActionMenu
                                            row={row}
                                            actions={actions(index)}
                                        />
                                        {processingRow === index && (
                                            <span className="ml-2 text-xs text-gray-500">Processing...</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Footer */}
                {/* <div className="grid grid-cols-4 gap-6 mt-10 text-center font-semibold">
                    <p className="border-t pt-2">Prepared By</p>
                    <p className="border-t pt-2">Issued By</p>
                    <p className="border-t pt-2">Reviewed By</p>
                    <p className="border-t pt-2">Approved By</p>
                </div> */}
            </div>

            {/* GRN Selection Modal */}
            {isGrnModelOpen && (
                <>
                    <div
                        className="fixed inset-0 z-40 h-screen bg-black/50 backdrop-blur-sm"
                        onClick={() => setIsGrnModelOpen(false)}
                    />

                    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                        <div
                            className="w-full max-w-2xl bg-white rounded-xl shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div className="flex items-center justify-between px-5 py-4 border-b">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-700">GRN Selection</h2>
                                    <p className="text-xs text-gray-400">Select GRN and enter issue quantity</p>
                                    <p className="text-xs text-black mt-0.5">
                                        Required Qty —{" "}
                                        <span className="font-semibold">{requiredQty}</span>
                                    </p>
                                    {wipData && (
                                        <p className="text-xs mt-0.5">
                                            WIP Stock —{" "}
                                            <span className={`font-semibold ${isWipCovering ? "text-emerald-600" : "text-orange-500"}`}>
                                                {wipData.wip}
                                            </span>
                                            {isWipCovering ? (
                                                <span className="ml-2 text-emerald-600 font-medium">
                                                    WIP covers required qty
                                                </span>
                                            ) : (
                                                <span className="ml-2 text-orange-500 font-medium">
                                                    — need {requiredQty - wipData.wip} more from GRN
                                                </span>
                                            )}
                                        </p>
                                    )}
                                </div>
                                <button
                                    onClick={() => setIsGrnModelOpen(false)}
                                    className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500 text-lg"
                                >
                                    ✕
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="px-5 py-4 max-h-[55vh] overflow-y-auto">

                                {/* Column headers */}
                                <div className="sticky top-0 z-10 grid grid-cols-5 bg-gray-100 text-xs font-semibold text-gray-600 border rounded-t">
                                    <div className="p-2 border-r text-center">GRN No</div>
                                    <div className="p-2 border-r text-center">GRN Date</div>
                                    <div className="p-2 border-r text-center">Opening Qty</div>
                                    <div className="p-2 border-r text-center">Available</div>
                                    <div className="p-2 text-center">Issue Qty</div>
                                </div>

                                {isGrnLoading && (
                                    <div className="text-center py-6 text-sm text-gray-400">
                                        Loading GRN records…
                                    </div>
                                )}

                                {!isGrnLoading && grnInventoryData.map((item, index) => {
                                    // Lock all rows when WIP covers required qty
                                    const prev = index > 0 ? grnInventoryData[index - 1] : null;
                                    const fifoLocked =
                                        index !== 0 &&
                                        (!prev?.issuedQty || prev.issuedQty < prev.availableQty);
                                    const isReadOnly = isWipCovering || fifoLocked;

                                    return (
                                        <div
                                            key={item._id}
                                            className={`grid grid-cols-5 text-xs border border-t-0 transition ${isWipCovering
                                                ? "bg-gray-50 opacity-60"
                                                : "hover:bg-blue-50"
                                                }`}
                                        >
                                            <div className="p-2 border-r text-center font-medium">
                                                {item.grnId?.grnNumber}
                                            </div>
                                            <div className="p-2 border-r text-center">
                                                {new Date(item.grnId?.grnDate).toLocaleDateString()}
                                            </div>
                                            <div className="p-2 border-r text-center text-gray-500">
                                                {item.openingQty}
                                            </div>
                                            <div className="p-2 border-r text-center font-semibold text-green-600">
                                                {item.availableQty}
                                            </div>
                                            <div className="p-1">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    readOnly={isReadOnly}
                                                    disabled={isReadOnly}
                                                    value={item.issuedQty ?? ""}
                                                    placeholder="0"
                                                    onChange={(e) =>
                                                        handleGrnInputChange(index, Number(e.target.value))
                                                    }
                                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                                    className={`w-full h-8 px-2 text-xs text-center border rounded-md outline-none ${isReadOnly
                                                        ? "bg-gray-100 cursor-not-allowed text-gray-400"
                                                        : "focus:ring-1 focus:ring-blue-500"
                                                        }`}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}

                                {!isGrnLoading && grnInventoryData.length === 0 && (
                                    <div className="text-center py-6 text-sm text-gray-400">
                                        No GRN records found
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className="flex justify-end gap-3 px-5 py-4 border-t bg-gray-50 rounded-b-xl">
                                <button
                                    onClick={() => {
                                        setIsGrnModelOpen(false);
                                        setSelectedRowIndex(null);
                                        setGrnInventoryData([]);
                                        setWipData(null);
                                        setIsWipCovering(false);
                                    }}
                                    className="px-4 py-2 text-sm border rounded-md text-gray-600 hover:bg-gray-100"
                                >
                                    Cancel
                                </button>

                                <button
                                    onClick={handleConfirmGrnSelection}
                                    disabled={!isWipCovering && totalAvailableQty < requiredQty}
                                    className={`px-4 py-2 text-sm rounded-md text-white ${isWipCovering || totalAvailableQty >= requiredQty
                                        ? "bg-blue-600 hover:bg-blue-700 cursor-pointer"
                                        : "bg-gray-400 cursor-not-allowed"
                                        }`}
                                >
                                    Confirm
                                </button>

                                {!isWipCovering && totalAvailableQty < requiredQty && (
                                    <button
                                        onClick={handleMakePurchaseOrder}
                                        className="px-4 py-2 text-sm rounded-md text-white bg-orange-500 hover:bg-orange-600 cursor-pointer"
                                    >
                                        Purchase
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </>
            )}

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 mt-6">
                <button
                    onClick={handleCancel}
                    className="px-5 py-1 rounded-md border border-gray-400 text-gray-600 hover:bg-gray-100"
                >
                    Cancel
                </button>

                {/* <button
                    onClick={handleSave}
                    className="px-5 py-1 rounded-md bg-green-600 hover:bg-green-700 text-white"
                >
                    Update Excess Issue Note
                </button> */}
            </div>
        </div>
    );
};

export default EditStoreEIN;