import { useEffect, useRef, useState } from "react";
import EwayBillTemplateA from "./EwayBillTemplateA";
import { useReactToPrint } from "react-to-print";
import { useNavigate, useParams } from "react-router-dom";
import Constants from "@constants/api";
import axios from "axios";
import { toast } from "react-toastify";
import type { EwayBillPrintDetails } from "@models/eway-bill";
import LoaderSpinner from "@components/admin/LoaderSpinner";

const ViewEwayBill: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const [isFetching, setIsFetching] = useState(true);
    const [details, setDetails] = useState<EwayBillPrintDetails | null>(null);

    useEffect(() => {
        const fetchDetails = async () => {
            try {
                setIsFetching(true);
                const response = await axios.get(`${Constants.FETCH_EWAY_BILL_PRINT_DETAILS_URL}/${id}`);
                if (response.data.data) {
                    setDetails(response.data.data);
                } else {
                    toast.error('E-Way Bill not found.');
                }
            } catch (error: any) {
                console.error('Error fetching E-Way Bill print details:', error);
                toast.error(error.response?.data?.message || 'Failed to load E-Way Bill details.');
            } finally {
                setIsFetching(false);
            }
        };
        if (id) {
            fetchDetails();
        }
    }, [id]);

    const navigate = useNavigate();
    const componentRef = useRef<HTMLDivElement>(null);

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: `${details?.ewayBill.ewayBillNumber || 'eway-bill'}`,
        pageStyle: `
    @page {
        size: A4 portrait;
        margin: 2mm 5mm 2mm 5mm;
    }

    @media print {
        html, body {
            width: 210mm;
            margin: 0;
            padding: 0;
        }

        [data-print-content] {
            display: block !important;
            width: 210mm;
        }

        [data-print-content] > div {
            width: 210mm;
            height: 285mm;
            box-sizing: border-box;
        }

        * {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            page-break-inside: avoid;
        }

        [data-print-content] > * {
            margin: 0 !important;
            max-width: 100% !important;
            width: 210mm !important;
            height: 297mm !important;
            box-sizing: border-box !important;
        }
    }
        `,
    });

    if (isFetching) {
        return (
            <div className="p-6 space-y-4 flex items-center justify-center h-screen">
                <LoaderSpinner />
            </div>
        );
    }

    return (
        <>
            <div ref={componentRef} data-print-content>
                {details ? (
                    <EwayBillTemplateA data={details} />
                ) : (
                    <p>E-Way Bill not found.</p>
                )}
            </div>

            <div className="flex p-12 font-sans text-gray-950 max-w-5xl mx-auto my-8">
                {details && (
                    <button
                        onClick={handlePrint}
                        className="mr-4 bg-purple-600 hover:bg-gray-950 text-white px-4 py-2 rounded cursor-pointer"
                    >
                        Print / Save as PDF
                    </button>
                )}
                <button
                    onClick={() => navigate("/admin/invoices")}
                    className="bg-gray-300 hover:bg-gray-400 text-gray-950 px-4 py-2 rounded cursor-pointer"
                >
                    Back
                </button>
            </div>
        </>
    );
};

export default ViewEwayBill;
