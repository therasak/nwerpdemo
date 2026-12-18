import React, { useState } from "react";

interface SupplierCardProps {
    profileImage?: string | null;
    supplier_name: string;
    supplier_email?: string;
    supplier_phone?: string;
    supplier_gst?: string;
    fc_id?: string;
    defaultImage?: string;
    className?: string;
}

const SupplierCard: React.FC<SupplierCardProps> = ({
    profileImage,
    supplier_name,
    supplier_email,
    supplier_phone,
    supplier_gst,
    fc_id,
    defaultImage,
    className = "",
}) => {
    const [imgError, setImgError] = useState(false);

    const firstLetter = supplier_name.charAt(0).toUpperCase();
    const shouldShowFallback = !profileImage || imgError;

    return (
        <div
            className={`flex gap-3 p-4 bg-gray-50 border border-gray-200 rounded-md ${className}`}
        >
            {/* Avatar */}
            <div className="w-15 h-15 flex items-center justify-center rounded bg-white border border-gray-200">
                {shouldShowFallback ? (
                    defaultImage ? (
                        <img
                            src={defaultImage}
                            alt="Default Supplier"
                            className="w-12 h-12 object-contain"
                        />
                    ) : (
                        <div className="w-12 h-12 flex items-center justify-center rounded-full bg-purple-600 text-white font-bold text-xl">
                            {firstLetter || "?"}
                        </div>
                    )
                ) : (
                    <img
                        src={profileImage}
                        alt={supplier_name}
                        className="w-12 h-12 object-contain"
                        onError={() => setImgError(true)}
                    />
                )}
            </div>

            {/* Details */}
            <div>
                <h4 className="font-semibold text-gray-950 uppercase">
                    {supplier_name}
                </h4>
                {supplier_email && (
                    <p className="text-sm text-gray-600">
                        <span className="font-semibold">Email :</span> {supplier_email}
                    </p>
                )}
                {supplier_phone && (
                    <p className="text-sm text-gray-500">
                        <span className="font-semibold">Phone :</span> {supplier_phone}
                    </p>
                )}
                {supplier_gst && (
                    <p className="text-sm text-gray-500">
                        <span className="font-semibold">GST :</span> {supplier_gst}
                    </p>
                )}
                {fc_id && (
                    <p className="text-sm text-gray-500">
                        <span className="font-semibold">ID :</span> {fc_id}
                    </p>
                )}
            </div>
        </div>
    );
};

export default SupplierCard;
