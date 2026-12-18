import FullPageLoader from "@components/admin/FullPageLoader";
import QuillEditor from "@components/admin/QuillEditor";
import Constants from "@constants/api";
import useDateFormatter from "@hooks/useDateFormatter";
import type { RootState } from "@store/index";
import axios from "axios";
import { Loader2, Send, Settings } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

interface SMTPSettings {
    from: string;
    fromName: string;
    host: string;
    port: number;
    username: string;
}

interface SaleOrderData {
    id: string;
    saleOrderId: string;
    saleOrderNumber: string;
    saleOrderDate: string;
    grandTotal: number;
    billTo: {
        name: string;
        email: string;
        phone: string;
    };
}

interface EmailFormData {
    saleOrderId: string;
    to: string;
    cc: string | null;
    subject: string;
    htmlContent: string;
    status: string;
}

const EmailSaleOrder: React.FC = () => {
    const navigate = useNavigate();
    const { token, user } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const { formatDate } = useDateFormatter();

    const { id: saleOrderId } = useParams<{ id: string }>();
    const [saleOrderDetails, setSaleOrderDetails] = useState<SaleOrderData | null>(null);
    const [emailSettings, setEmailSettings] = useState<SMTPSettings>({
        from: "",
        fromName: "",
        host: "",
        port: 0,
        username: "",
    });

    const [isSMTPNotConfigured, setIsSMTPNotConfigured] = useState(false);
    const [isFetchingEmailSettings, setIsFetchingEmailSettings] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [editorContent, setEditorContent] = useState("");
    const [formData, setFormData] = useState<EmailFormData>({
        saleOrderId: saleOrderId || "",
        to: "",
        cc: "",
        subject: "",
        htmlContent: "",
        status: "sent",
    });
    const [isInitialized, setIsInitialized] = useState<boolean>(false);

    // fetch email settings
    useEffect(() => {
        const fetchEmailSettings = async () => {
            try {
                setIsFetchingEmailSettings(true);
                const response = await axios.get(Constants.GET_EMAIL_SETTINGS_URL, {
                    params: { userId: user?.id },
                    headers: { Authorization: `Bearer ${token}` },
                });

                const data = response.data.data;
                if (data) {
                    const settings = data.smtp_status
                        ? {
                            from: data.smtpFromEmail,
                            fromName: data.smtpFromName,
                            host: data.smtpHost,
                            port: data.smtpPort,
                            username: data.smtpUsername,
                        }
                        : data.node_status
                            ? {
                                from: data.nodeFromEmail,
                                fromName: data.nodeFromName,
                                host: data.nodeHost,
                                port: data.nodePort,
                                username: data.nodeUsername,
                            }
                            : null;

                    if (settings) setEmailSettings(settings);

                    // if any SMTP field missing
                    if (
                        !settings ||
                        !settings.from ||
                        !settings.fromName ||
                        !settings.host ||
                        !settings.port ||
                        !settings.username
                    ) {
                        setIsSMTPNotConfigured(true);
                    }
                } else {
                    setIsSMTPNotConfigured(true);
                }
            } catch (error) {
                console.error("Error fetching email settings:", error);
                setIsSMTPNotConfigured(true);
            } finally {
                setIsFetchingEmailSettings(false);
            }
        };

        fetchEmailSettings();
    }, [token, user]);

    // fetch saleOrder details
    useEffect(() => {
        const fetchSaleOrderDetails = async () => {
            try {
                const response = await axios.get(
                    `${Constants.FETCH_VIEW_SALEORDER_URL}/${saleOrderId}`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                setSaleOrderDetails(response.data.data);
            } catch (error) {
                console.error("Error fetching saleOrder details:", error);
            }
        };

        if (saleOrderId && token) fetchSaleOrderDetails();
    }, [saleOrderId, token]);

    // build dynamic email template
    useEffect(() => {
        if (saleOrderDetails && !isInitialized) {
            const customerName = saleOrderDetails.billTo.name ?? "Customer";
            const saleOrderNumber = saleOrderDetails.saleOrderNumber ?? "";
            const saleOrderDate = formatDate(saleOrderDetails.saleOrderDate, "MMMM DD, YYYY");
            const grandTotal = saleOrderDetails.grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? 0;
            const companyName = systemSettings?.company.companyName ?? "";
            const viewSaleOrderLink = `${window.location.origin}/admin/view-sale-order/${saleOrderDetails.id}`;

            const template = `<h2 style="font-family:Arial,sans-serif;background-color:#4191f2;font-size:24px;text-align:center;padding:8px;color:#fff;margin:0 0 12px 0">Sale Order #${saleOrderNumber}</h2><p style="font-family:Arial,sans-serif;font-size:16px;color:#333;">Dear ${customerName},</p><p style="font-family:Arial,sans-serif;font-size:16px;color:#333;">We appreciate your interest in our services. Please find below the details of your sale order for your review.</p><br><p style="font-family:Arial,sans-serif;font-size:14px;text-transform:uppercase;color:#555;text-align:center;margin:0 0 4px 0">Total Amount</p><p style="font-family:Arial,sans-serif;font-size:32px;font-weight:700;color:#d61915;text-align:center;margin:0 0 12px 0">${grandTotal}</p><p style="text-align:center;margin:0 0 12px 0"><a href="${viewSaleOrderLink}" style="display:inline-block;padding:10px 20px;background-color:#4191f2;color:#fff;text-decoration:none;border-radius:4px;">View Sale Order</a></p><p style="font-family:Arial,sans-serif;font-size:16px;color:#333;"><strong>Sale Order Date:</strong> ${saleOrderDate}</p><p style="font-family:Arial,sans-serif;font-size:16px;color:#333;">Should you have any questions or require adjustments, please don’t hesitate to reach out. We look forward to working with you.</p><p style="font-family:Arial,sans-serif;font-size:16px;color:#333;">Warm regards,<br/>The ${companyName} Team</p>`;

            setEditorContent(template);
            setFormData({
                saleOrderId: saleOrderDetails.id,
                to: saleOrderDetails.billTo.email ?? "",
                cc: "",
                subject: `Sale Order #${saleOrderNumber} from ${companyName}`,
                htmlContent: template,
                status: "sent",
            });
            setIsInitialized(true);
        }
    }, [saleOrderDetails]);

    useEffect(() => {
        setFormData((prev) => ({ ...prev, htmlContent: editorContent }));
    }, [editorContent]);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        try {
            setIsSubmitting(true);
            const response = await axios.post(Constants.SEND_SALEORDER_MAIL_URL, formData, {
                headers: { Authorization: `Bearer ${token}` },
            });
            toast.success(response.data.message);
            navigate("/admin/sale-order", { replace: true });
        } catch (error) {
            toast.error("Failed to send saleOrder.");
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isFetchingEmailSettings) return <FullPageLoader />;

    if (isSMTPNotConfigured) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] bg-gray-50 rounded-lg border border-gray-200">
                <Settings className="w-16 h-16 text-gray-400 mb-4" />
                <h2 className="text-xl font-semibold text-gray-700 mb-2">SMTP Not Configured</h2>
                <p className="text-gray-500 mb-4 text-center">
                    You need to configure your SMTP or NodeMailer settings before sending saleOrders.
                </p>
                <button
                    onClick={() => navigate("/admin/settings/email-settings")}
                    className="px-6 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 flex items-center gap-2"
                >
                    <Settings size={18} /> Configure Email Settings
                </button>
            </div>
        );
    }

    return (
        <>
            <div className="sticky top-0 z-10 p-2 mb-4">
                <h4 className="text-2xl text-gray-700 font-semibold">
                    Email Sale Order to {saleOrderDetails?.billTo?.name || "Customer"}
                </h4>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="border border-gray-200 rounded-lg bg-white shadow-sm">
                    {/* From */}
                    <div className="p-4 flex items-center gap-4">
                        <label className="w-32 text-gray-600 font-medium">From</label>
                        <input
                            type="email"
                            value={emailSettings.from}
                            disabled
                            className="flex-1 border border-gray-200 rounded-md p-2 bg-gray-100 text-gray-700"
                        />
                    </div>

                    {/* To */}
                    <div className="p-4 flex items-center gap-4">
                        <label className="w-32 text-gray-600 font-medium">To</label>
                        <input
                            type="text"
                            value={formData.to}
                            onChange={(e) =>
                                setFormData((prev) => ({
                                    ...prev,
                                    to: e.target.value,
                                }))
                            }
                            placeholder="customer@email.com"
                            className="flex-1 border border-gray-200 rounded-md p-2 text-gray-700"
                        />
                    </div>

                    {/* CC */}
                    <div className="p-4 flex items-center gap-4">
                        <label className="w-32 text-gray-600 font-medium">CC</label>
                        <input
                            type="text"
                            value={formData.cc || ""}
                            onChange={(e) =>
                                setFormData((prev) => ({
                                    ...prev,
                                    cc: e.target.value,
                                }))
                            }
                            placeholder="customer@email.com"
                            className="flex-1 border border-gray-200 rounded-md p-2 text-gray-700"
                        />
                    </div>

                    {/* Subject */}
                    <div className="p-4 flex items-center gap-4">
                        <label className="w-32 text-gray-600 font-medium">Subject</label>
                        <input
                            type="text"
                            value={formData.subject}
                            onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                            className="flex-1 border border-gray-200 rounded-md p-2 focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600"
                        />
                    </div>

                    {/* Quill Editor */}
                    <div className="p-4">
                        <QuillEditor
                            value={formData.htmlContent}
                            onChange={(html) => setEditorContent(html)}
                        />
                    </div>
                </div>

                {/* Footer actions */}
                <div className="flex justify-end gap-3 mt-4">
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="px-4 py-2 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-md shadow-sm hover:bg-gray-800 focus:outline-none flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <>
                                <Loader2 size={16} className="animate-spin" /> Sending...
                            </>
                        ) : (
                            <>
                                <Send size={16} /> Send
                            </>
                        )}
                    </button>
                </div>
            </form>
        </>
    );
};

export default EmailSaleOrder;
