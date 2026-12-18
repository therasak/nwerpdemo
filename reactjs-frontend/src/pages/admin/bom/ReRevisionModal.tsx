import {useState} from "react";
import type {FC} from "react";
import axios from "axios";
import {toast} from "react-toastify";
import {useSelector} from "react-redux";
import Constants from "@constants/api";
import type {RootState} from "@store/index";

interface ReRevisionModalProps {
    product: {_id: string; name: string};
    onClose: () => void;
    onDone: () => void;
}

// Sends a reviewed/approved BOM back to "Under Revision" so it can be edited as a new revision
const ReRevisionModal: FC<ReRevisionModalProps> = ({product, onClose, onDone}) => {
    const {token} = useSelector((state: RootState) => state.auth);
    const [revisionReason, setRevisionReason] = useState<string>("");
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

    const handleConfirmRevision = async () => {
        if (!revisionReason.trim()) {
            toast.error("Please enter the reason for revision.");
            return;
        }

        try {
            setIsSubmitting(true);
            const response = await axios.put(
                Constants.RE_REVISON,
                {
                    revisionReason,
                    selectedProduct: {_id: product._id}
                },
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            toast.success(
                response.data?.message || "BOM moved for re-revision successfully."
            );
            onDone();
        } catch (err) {
            console.error(err);

            toast.error(
                (axios.isAxiosError(err) && err.response?.data?.message) ||
                "Failed to move BOM for re-revision."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
                {/* Header */}
                <div className="border-b px-6 py-4">
                    <h2 className="text-lg font-semibold text-gray-800">
                        Confirm Revision
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                        The BOM goes back to Under Revision. It must be edited, reviewed and approved again.
                    </p>
                </div>

                {/* Body */}
                <div className="space-y-5 px-6 py-5">
                    {/* Product Name */}
                    <div>
                        <label className="mb-2 block text-sm font-medium text-gray-700">
                            Product Name
                        </label>
                        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-medium text-gray-800">
                            {product.name}
                        </div>
                    </div>

                    {/* Reason */}
                    <div>
                        <label className="mb-2 block text-sm font-medium text-gray-700">
                            Reason for Revision
                            <span className="ml-1 text-red-500">*</span>
                        </label>

                        <textarea
                            rows={4}
                            value={revisionReason}
                            onChange={(e) => setRevisionReason(e.target.value)}
                            placeholder="Enter the reason for revision..."
                            className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-200"
                        />
                    </div>
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-3 border-t px-6 py-4">
                    <button
                        onClick={onClose}
                        className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                    >
                        Cancel
                    </button>

                    <button
                        onClick={handleConfirmRevision}
                        disabled={!revisionReason.trim() || isSubmitting}
                        className="rounded-lg bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300"
                    >
                        {isSubmitting ? "Sending..." : "Confirm Revision"}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ReRevisionModal;
