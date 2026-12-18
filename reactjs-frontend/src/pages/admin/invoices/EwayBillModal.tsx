import SubmitButton from "@components/admin/SubmitButton";
import DateInput from "@components/admin/DateInput";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import DeleteConfirmationModal from "@components/admin/DeleteConfirmationModal";
import Constants from "@constants/api";
import type { RootState } from "@store/index";
import axios from "axios";
import { useEffect, useState, type ReactNode } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
    BanIcon, PencilIcon, PrinterIcon, Truck, Hash, Calendar,
    Route, CheckCircle2, TriangleAlert, X
} from "lucide-react";
import useDateFormatter from "@hooks/useDateFormatter";
import type { EwayBillDetails, EwayBillFormData, TransportMode } from "@models/eway-bill";

const CANCEL_REASONS: {code: string, label: string}[] = [
    {code: '1', label: 'Duplicate'},
    {code: '2', label: 'Order Cancelled'},
    {code: '3', label: 'Data Entry Mistake'},
    {code: '4', label: 'Others'}
];

interface EwayBillModalProps {
    isOpen: boolean;
    onClose: () => void;
    invoiceId: string;
    invoiceNumber: string;
    totalAmount: number;
    onSuccess?: () => void;
}

const transportModeOptions: TransportMode[] = ['Road', 'Rail', 'Air', 'Ship'];

const initialFormData: EwayBillFormData = {
    invoiceId: '',
    transportMode: '',
    vehicleNumber: '',
    transporterId: '',
    transporterName: '',
    transportDocumentNumber: '',
    transportDocumentDate: null,
    approximateDistance: ''
};

const inputClass = "mt-1 border border-gray-300 rounded-lg px-3.5 py-2.5 w-full text-sm text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors";

const StatCard: React.FC<{ icon: ReactNode; label: string; value: ReactNode }> = ({ icon, label, value }) => (
    <div className="bg-white rounded-lg p-3 shadow-sm border border-gray-100">
        <div className="flex items-center gap-1.5 text-gray-400 mb-1">
            {icon}
            <span className="text-[11px] font-semibold uppercase tracking-wide">{label}</span>
        </div>
        <p className="text-sm font-bold text-gray-900 wrap-break-word">{value}</p>
    </div>
);

const StatusBadge: React.FC<{ status: 'ACT' | 'CNL' }> = ({ status }) => (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
        status === 'ACT' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
    }`}>
        {status === 'ACT' ? <CheckCircle2 size={13} /> : <TriangleAlert size={13} />}
        {status === 'ACT' ? 'Active' : 'Cancelled'}
    </span>
);

const FieldLabel: React.FC<{ children: ReactNode; required?: boolean }> = ({ children, required }) => (
    <label className="block text-sm font-medium text-gray-700">
        {children} {required && <em className="text-red-500 not-italic">*</em>}
    </label>
);

const EwayBillModal: React.FC<EwayBillModalProps> = ({ isOpen, onClose, invoiceId, invoiceNumber, totalAmount, onSuccess }) => {
    const { token } = useSelector((state: RootState) => state.auth);
    const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
    const { formatDate } = useDateFormatter();
    const dateFormat = systemSettings?.dateFormat.format || 'DD-MM-YYYY';

    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isCancelling, setIsCancelling] = useState(false);
    const [existingBill, setExistingBill] = useState<EwayBillDetails | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [showCancelForm, setShowCancelForm] = useState(false);
    const [cancelReasonCode, setCancelReasonCode] = useState('');
    const [cancelRemarks, setCancelRemarks] = useState('');
    const [cancelError, setCancelError] = useState('');
    const [formData, setFormData] = useState<EwayBillFormData>(initialFormData);
    const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
    const [confirmAction, setConfirmAction] = useState<'generate' | 'update' | 'cancel' | null>(null);

    useEffect(() => {
        if (isOpen && invoiceId) {
            setFormData({ ...initialFormData, invoiceId });
            setFormErrors({});
            setIsEditing(false);
            setShowCancelForm(false);
            setCancelReasonCode('');
            setCancelRemarks('');
            setCancelError('');
            setConfirmAction(null);
            fetchExistingBill();
        }
    }, [isOpen, invoiceId]);

    const fetchExistingBill = async () => {
        try {
            setIsLoading(true);
            const response = await axios.get(`${Constants.GET_EWAY_BILL_BY_INVOICE_URL}/${invoiceId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setExistingBill(response.data.data || null);
        } catch (error: any) {
            console.error('Error fetching E-Way Bill:', error);
            toast.error(error.response?.data?.message || 'Failed to fetch E-Way Bill details.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleFormChange = (field: keyof EwayBillFormData, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const validateForm = (): boolean => {
        const newErrors: { [key: string]: string } = {};

        if (!formData.transportMode) {
            newErrors.transportMode = 'Please select a transport mode.';
        }

        if (formData.transportMode === 'Road' && !formData.vehicleNumber.trim()) {
            newErrors.vehicleNumber = 'Vehicle number is required for Road transport.';
        }

        if (['Rail', 'Air', 'Ship'].includes(formData.transportMode)) {
            if (!formData.transportDocumentNumber.trim()) {
                newErrors.transportDocumentNumber = 'Transport document number is required.';
            }
            if (!formData.transportDocumentDate) {
                newErrors.transportDocumentDate = 'Transport document date is required.';
            }
        }

        if (!formData.approximateDistance) {
            newErrors.approximateDistance = 'Approximate distance is required.';
        } else if (Number(formData.approximateDistance) <= 0) {
            newErrors.approximateDistance = 'Approximate distance must be greater than 0.';
        }

        if (formData.transporterId && !/^[0-9A-Za-z]{15}$/.test(formData.transporterId.trim())) {
            newErrors.transporterId = 'Transporter GSTIN must be 15 characters.';
        }

        if (Object.keys(newErrors).length > 0) {
            setFormErrors(newErrors);
            return false;
        }

        setFormErrors({});
        return true;
    };

    const buildTransportPayload = () => ({
        transportMode: formData.transportMode,
        vehicleNumber: formData.vehicleNumber,
        transporterId: formData.transporterId,
        transporterName: formData.transporterName,
        transportDocumentNumber: formData.transportDocumentNumber,
        transportDocumentDate: formData.transportDocumentDate,
        approximateDistance: Number(formData.approximateDistance)
    });

    // Runs the actual API call -- only ever invoked from the confirmation
    // popup's "Confirm" button, never directly off the form submit.
    const handleGenerate = async () => {
        try {
            setIsSaving(true);
            const response = await axios.post(Constants.GENERATE_EWAY_BILL_URL, {
                invoiceId,
                ...buildTransportPayload()
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (response.data.data) {
                toast.success('E-Way Bill generated successfully.');
                setExistingBill(response.data.data);
                onSuccess?.();
            }
        } catch (error: any) {
            console.error('Error generating E-Way Bill:', error);
            toast.error(error.response?.data?.message || 'Failed to generate E-Way Bill');
        } finally {
            setIsSaving(false);
            setConfirmAction(null);
        }
    };

    // Runs the actual API call -- only ever invoked from the confirmation
    // popup's "Confirm" button, never directly off the form submit.
    const handleUpdate = async () => {
        if (!existingBill) return;

        try {
            setIsSaving(true);
            const response = await axios.put(`${Constants.EWAY_BILL_URL}/${existingBill.id}`, buildTransportPayload(), {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (response.data.data) {
                toast.success('E-Way Bill updated successfully.');
                setExistingBill(response.data.data);
                setIsEditing(false);
                onSuccess?.();
            }
        } catch (error: any) {
            console.error('Error updating E-Way Bill:', error);
            toast.error(error.response?.data?.message || 'Failed to update E-Way Bill');
        } finally {
            setIsSaving(false);
            setConfirmAction(null);
        }
    };

    // Field-level validation (and eligibility) happens immediately on submit,
    // same as before -- only once the form itself is valid do we ask for
    // confirmation, right before the actual API call fires.
    const handleFormSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (totalAmount < 50000) {
            toast.error('E-Way Bill can only be generated for invoices with total amount of ₹50,000 or more.');
            return;
        }

        if (!validateForm()) {
            return;
        }

        setConfirmAction(isEditMode ? 'update' : 'generate');
    };

    const handleEditClick = () => {
        if (!existingBill) return;
        setFormData({
            invoiceId,
            transportMode: existingBill.transportMode,
            vehicleNumber: existingBill.vehicleNumber || '',
            transporterId: existingBill.transporterId || '',
            transporterName: existingBill.transporterName || '',
            transportDocumentNumber: existingBill.transportDocumentNumber || '',
            transportDocumentDate: existingBill.transportDocumentDate ? new Date(existingBill.transportDocumentDate) : null,
            approximateDistance: String(existingBill.approximateDistance ?? '')
        });
        setFormErrors({});
        setIsEditing(true);
    };

    const handleCancelEdit = () => {
        setIsEditing(false);
        setFormErrors({});
    };

    // Runs the actual API call -- only ever invoked from the confirmation
    // popup's "Confirm" button, never directly off the "Confirm Cancellation" click.
    const handleCancelSubmit = async () => {
        if (!existingBill) return;

        try {
            setIsCancelling(true);
            const response = await axios.post(`${Constants.CANCEL_EWAY_BILL_URL}/${existingBill.id}`, {
                cancelReasonCode,
                cancelRemarks
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (response.data.data) {
                toast.success('E-Way Bill cancelled successfully.');
                setExistingBill(response.data.data);
                setShowCancelForm(false);
                onSuccess?.();
            }
        } catch (error: any) {
            console.error('Error cancelling E-Way Bill:', error);
            toast.error(error.response?.data?.message || 'Failed to cancel E-Way Bill');
        } finally {
            setIsCancelling(false);
            setConfirmAction(null);
        }
    };

    const handleCancelClick = () => {
        if (!cancelReasonCode) {
            setCancelError('Please select a cancellation reason.');
            return;
        }
        setCancelError('');
        setConfirmAction('cancel');
    };

    const isEditMode = !!existingBill && isEditing;
    const isNotEligible = !isEditMode && totalAmount < 50000;
    const isViewMode = !!existingBill && !isEditing;

    const CONFIRM_CONTENT: Record<'generate' | 'update' | 'cancel', { title: string; message: string }> = {
        generate: {
            title: 'Generate E-Way Bill?',
            message: 'This will file the E-Way Bill with the government portal for this invoice. Please confirm the transport details are correct before proceeding.'
        },
        update: {
            title: 'Save E-Way Bill Changes?',
            message: 'This will update the transport details on the existing E-Way Bill.'
        },
        cancel: {
            title: 'Cancel E-Way Bill?',
            message: 'This will cancel the E-Way Bill with the government portal. This action cannot be undone.'
        }
    };
    const isConfirmBusy = isSaving || isCancelling;

    if (!isOpen) return null;

    return (
        <>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                {/* Backdrop */}
                <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

                {/* Panel */}
                <div className="relative bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden z-10 flex flex-col">
                    {/* Header */}
                    <div className="flex justify-between items-start gap-3 p-5 sm:p-6 border-b border-gray-200 bg-linear-to-r from-purple-50 to-white shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-100 text-purple-600">
                                <Truck size={20} />
                            </div>
                            <div>
                                <h2 className="text-lg font-semibold text-gray-900">
                                    {isEditMode ? 'Edit E-Way Bill' : isViewMode ? 'E-Way Bill Details' : 'Generate E-Way Bill'}
                                </h2>
                                <p className="text-sm text-gray-500">Invoice #{invoiceNumber}</p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer shrink-0"
                            aria-label="Close"
                        >
                            <X size={22} />
                        </button>
                    </div>

                    {/* Body */}
                    <div className="overflow-y-auto p-5 sm:p-6 flex-1">
                        {isLoading ? (
                            <div className="py-10">
                                <LoaderSpinner />
                            </div>
                        ) : isViewMode && existingBill ? (
                            <div>
                                <div className="flex items-center justify-between mb-4">
                                    <StatusBadge status={existingBill.status} />
                                    {existingBill.generatedAt && (
                                        <span className="text-xs text-gray-400">
                                            Generated {formatDate(existingBill.generatedAt, dateFormat)}
                                        </span>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                                    <StatCard icon={<Hash size={13} />} label="E-Way Bill No" value={existingBill.ewayBillNumber} />
                                    <StatCard icon={<Calendar size={13} />} label="Generated On" value={formatDate(existingBill.ewayBillDate, dateFormat)} />
                                    <StatCard icon={<Calendar size={13} />} label="Valid Upto" value={formatDate(existingBill.validUpto, dateFormat)} />
                                    <StatCard icon={<Route size={13} />} label="Distance" value={`${existingBill.approximateDistance} km`} />
                                </div>

                                <div className="bg-gray-50 rounded-lg border border-gray-200 p-4">
                                    <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                                        <Truck size={13} /> Transport Details
                                    </h3>
                                    <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                                        <div>
                                            <span className="block text-gray-500 text-xs">Invoice Number</span>
                                            <span className="font-semibold text-gray-900">{existingBill.invoiceNumber}</span>
                                        </div>
                                        <div>
                                            <span className="block text-gray-500 text-xs">Transport Mode</span>
                                            <span className="font-semibold text-gray-900">{existingBill.transportMode}</span>
                                        </div>
                                        <div>
                                            <span className="block text-gray-500 text-xs">Vehicle Number</span>
                                            <span className="font-semibold text-gray-900">{existingBill.vehicleNumber || '-'}</span>
                                        </div>
                                        <div>
                                            <span className="block text-gray-500 text-xs">Transporter ID / GSTIN</span>
                                            <span className="font-semibold text-gray-900">{existingBill.transporterId || '-'}</span>
                                        </div>
                                        <div>
                                            <span className="block text-gray-500 text-xs">Transporter</span>
                                            <span className="font-semibold text-gray-900">{existingBill.transporterName || '-'}</span>
                                        </div>
                                        <div>
                                            <span className="block text-gray-500 text-xs">Transport Document No.</span>
                                            <span className="font-semibold text-gray-900">{existingBill.transportDocumentNumber || '-'}</span>
                                        </div>
                                    </div>
                                </div>

                                {existingBill.status === 'CNL' && existingBill.cancellationReason && (
                                    <div className="mt-4 flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg p-3">
                                        <TriangleAlert size={15} className="text-red-600 mt-0.5 shrink-0" />
                                        <p className="text-red-700 text-sm">{existingBill.cancellationReason}</p>
                                    </div>
                                )}

                                {existingBill.status === 'ACT' && showCancelForm && (
                                    <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4">
                                        <div className="flex items-center gap-2 text-red-700 font-semibold mb-3 text-sm">
                                            <TriangleAlert size={15} /> Cancel this E-Way Bill
                                        </div>
                                        <FieldLabel required>Cancellation Reason</FieldLabel>
                                        <select
                                            value={cancelReasonCode}
                                            onChange={(e) => setCancelReasonCode(e.target.value)}
                                            className={`${inputClass} bg-white`}
                                        >
                                            <option value="">Select Reason</option>
                                            {CANCEL_REASONS.map((reason) => (
                                                <option key={reason.code} value={reason.code}>{reason.label}</option>
                                            ))}
                                        </select>
                                        {cancelError && <p className="text-red-500 text-xs mt-1">{cancelError}</p>}

                                        <div className="mt-3">
                                            <FieldLabel>Remarks (optional)</FieldLabel>
                                            <textarea
                                                value={cancelRemarks}
                                                onChange={(e) => setCancelRemarks(e.target.value)}
                                                rows={2}
                                                className={inputClass}
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="flex flex-wrap justify-end gap-2 mt-6">
                                    {!showCancelForm && (
                                        <a
                                            href={`/admin/view-eway-bill/${existingBill.id}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium text-sm py-2 px-4 rounded-lg cursor-pointer flex items-center gap-2 transition-colors"
                                        >
                                            <PrinterIcon size={14} /> View / Print
                                        </a>
                                    )}
                                    {existingBill.status === 'ACT' && !showCancelForm && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={handleEditClick}
                                                className="bg-purple-600 hover:bg-purple-700 text-white font-medium text-sm py-2 px-4 rounded-lg cursor-pointer flex items-center gap-2 transition-colors"
                                            >
                                                <PencilIcon size={14} /> Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setShowCancelForm(true)}
                                                className="bg-red-600 hover:bg-red-700 text-white font-medium text-sm py-2 px-4 rounded-lg cursor-pointer flex items-center gap-2 transition-colors"
                                            >
                                                <BanIcon size={14} /> Cancel E-Way Bill
                                            </button>
                                        </>
                                    )}
                                    {existingBill.status === 'ACT' && showCancelForm && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => { setShowCancelForm(false); setCancelError(''); }}
                                                className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium text-sm py-2 px-4 rounded-lg cursor-pointer transition-colors"
                                            >
                                                Back
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleCancelClick}
                                                disabled={isCancelling}
                                                className="bg-red-600 hover:bg-red-700 text-white font-medium text-sm py-2 px-4 rounded-lg cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed transition-colors"
                                            >
                                                {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                                            </button>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="bg-white hover:bg-gray-50 text-gray-700 font-medium text-sm py-2 px-4 rounded-lg border border-gray-300 cursor-pointer transition-colors"
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleFormSubmit} className="space-y-5">
                                <div className="bg-gray-50 rounded-lg border border-gray-200 p-4 grid grid-cols-2 gap-4">
                                    <div>
                                        <span className="block text-xs text-gray-500 uppercase tracking-wide mb-1">Invoice Number</span>
                                        <span className="font-semibold text-gray-900 text-sm">{invoiceNumber}</span>
                                    </div>
                                    <div>
                                        <span className="block text-xs text-gray-500 uppercase tracking-wide mb-1">Invoice Amount</span>
                                        <span className="font-semibold text-gray-900 text-sm">{totalAmount}</span>
                                    </div>
                                </div>

                                {isNotEligible && (
                                    <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg p-3">
                                        <TriangleAlert size={15} className="text-red-600 mt-0.5 shrink-0" />
                                        <p className="text-red-700 text-sm">
                                            E-Way Bill can only be generated for invoices with total amount of ₹50,000 or more.
                                        </p>
                                    </div>
                                )}

                                <div>
                                    <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                                        <Truck size={13} /> Transport Details
                                    </h3>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <FieldLabel required>Transport Mode</FieldLabel>
                                            <select
                                                value={formData.transportMode}
                                                onChange={(e) => handleFormChange('transportMode', e.target.value)}
                                                disabled={isNotEligible}
                                                className={`${inputClass} bg-white disabled:bg-gray-100 disabled:cursor-not-allowed`}
                                            >
                                                <option value="">Select Transport Mode</option>
                                                {transportModeOptions.map((mode) => (
                                                    <option key={mode} value={mode}>{mode}</option>
                                                ))}
                                            </select>
                                            {formErrors.transportMode && <p className="text-red-500 text-xs mt-1">{formErrors.transportMode}</p>}
                                        </div>

                                        <div>
                                            <FieldLabel required>Approximate Distance (km)</FieldLabel>
                                            <input
                                                type="number"
                                                min="1"
                                                disabled={isNotEligible}
                                                value={formData.approximateDistance}
                                                onChange={(e) => handleFormChange('approximateDistance', e.target.value)}
                                                className={`${inputClass} disabled:bg-gray-100 disabled:cursor-not-allowed`}
                                            />
                                            {formErrors.approximateDistance && <p className="text-red-500 text-xs mt-1">{formErrors.approximateDistance}</p>}
                                        </div>

                                        <div>
                                            <FieldLabel required={formData.transportMode === 'Road'}>Vehicle Number</FieldLabel>
                                            <input
                                                type="text"
                                                disabled={isNotEligible}
                                                value={formData.vehicleNumber}
                                                onChange={(e) => handleFormChange('vehicleNumber', e.target.value.toUpperCase())}
                                                placeholder="e.g. TN01AB1234"
                                                className={`${inputClass} disabled:bg-gray-100 disabled:cursor-not-allowed`}
                                            />
                                            {formErrors.vehicleNumber && <p className="text-red-500 text-xs mt-1">{formErrors.vehicleNumber}</p>}
                                        </div>

                                        <div>
                                            <FieldLabel>Transporter ID / GSTIN</FieldLabel>
                                            <input
                                                type="text"
                                                disabled={isNotEligible}
                                                value={formData.transporterId}
                                                onChange={(e) => handleFormChange('transporterId', e.target.value.toUpperCase())}
                                                className={`${inputClass} disabled:bg-gray-100 disabled:cursor-not-allowed`}
                                            />
                                            {formErrors.transporterId && <p className="text-red-500 text-xs mt-1">{formErrors.transporterId}</p>}
                                        </div>

                                        <div>
                                            <FieldLabel>Transporter Name</FieldLabel>
                                            <input
                                                type="text"
                                                disabled={isNotEligible}
                                                value={formData.transporterName}
                                                onChange={(e) => handleFormChange('transporterName', e.target.value)}
                                                className={`${inputClass} disabled:bg-gray-100 disabled:cursor-not-allowed`}
                                            />
                                        </div>

                                        <div>
                                            <FieldLabel required={['Rail', 'Air', 'Ship'].includes(formData.transportMode)}>
                                                Transport Document Number
                                            </FieldLabel>
                                            <input
                                                type="text"
                                                disabled={isNotEligible}
                                                value={formData.transportDocumentNumber}
                                                onChange={(e) => handleFormChange('transportDocumentNumber', e.target.value)}
                                                className={`${inputClass} disabled:bg-gray-100 disabled:cursor-not-allowed`}
                                            />
                                            {formErrors.transportDocumentNumber && <p className="text-red-500 text-xs mt-1">{formErrors.transportDocumentNumber}</p>}
                                        </div>

                                        <div>
                                            <DateInput
                                                label={`Transport Document Date${['Rail', 'Air', 'Ship'].includes(formData.transportMode) ? ' *' : ''}`}
                                                value={formData.transportDocumentDate}
                                                onChange={(date) => handleFormChange('transportDocumentDate', date)}
                                            />
                                            {formErrors.transportDocumentDate && <p className="text-red-500 text-xs mt-1">{formErrors.transportDocumentDate}</p>}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2 pt-2">
                                    <button
                                        type="button"
                                        onClick={isEditMode ? handleCancelEdit : onClose}
                                        className="bg-white hover:bg-gray-50 text-gray-700 font-medium text-sm py-2 px-4 rounded-lg border border-gray-300 cursor-pointer transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <SubmitButton isDisabled={isSaving || isNotEligible} isLoading={isSaving} mode={isEditMode ? "edit" : "create"}>
                                        {isEditMode ? "Save Changes" : "Generate E-Way Bill"}
                                    </SubmitButton>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            </div>

            <DeleteConfirmationModal
                isOpen={confirmAction !== null}
                onClose={() => (isConfirmBusy ? undefined : setConfirmAction(null))}
                onConfirm={() => {
                    if (confirmAction === 'generate') handleGenerate();
                    else if (confirmAction === 'update') handleUpdate();
                    else if (confirmAction === 'cancel') handleCancelSubmit();
                }}
                title={confirmAction ? CONFIRM_CONTENT[confirmAction].title : ''}
                message={confirmAction ? CONFIRM_CONTENT[confirmAction].message : ''}
                isDeleting={isConfirmBusy}
            />
        </>
    );
};

export default EwayBillModal;
