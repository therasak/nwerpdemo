import React from "react";

interface ConfirmationModalProps {
    isOpen: boolean;
    title?: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    onCancel: () => void;
    isLoading?: boolean;
    children?: React.ReactNode;
}

const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
    isOpen,
    title = "Confirm Action",
    message = "Are you sure you want to proceed?",
    confirmText = "Confirm",
    cancelText = "Cancel",
    onConfirm,
    onCancel,
    isLoading = false,
    children
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
                <div className="p-6">

                    {/* Icon */}
                    <div className="flex justify-center mb-4">
                        <div className="bg-yellow-100 rounded-full p-3">
                            <svg
                                className="w-6 h-6 text-yellow-600"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                    d="M12 9v2m0 4h.01M5 19h14L12 4 5 19z"
                                />
                            </svg>
                        </div>
                    </div>

                    {/* Title */}
                    <h3 className="text-lg font-semibold text-center text-gray-900 mb-2">
                        {title}
                    </h3>

                    {/* Message */}
                    <p className="text-center text-gray-600 mb-6">
                        {message}
                    </p>

                    {/*custome content */}
                     {children && (
                        <div className="mb-4">
                            {children}
                        </div>
                    )}

                    {/* Buttons */}
                    <div className="flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={onCancel}
                            disabled={isLoading}
                            className="px-4 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                        >
                            {cancelText}
                        </button>

                        <button
                            type="button"
                            onClick={onConfirm}
                            disabled={isLoading}
                            className="px-4 py-2 text-sm text-white bg-purple-600 rounded-md hover:bg-purple-700 flex items-center gap-2"
                        >
                            {isLoading ? "Processing..." : confirmText}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    );
};

export default ConfirmationModal;