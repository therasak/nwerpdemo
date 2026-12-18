import {useState, useRef, useEffect} from "react";
import type {FC, ChangeEvent} from "react";
import {Upload, Save} from "lucide-react";
import type {RootState} from "@store/index";
import {useSelector} from "react-redux";
import axios from "axios";
import {toast} from "react-toastify";
import Constants from "@constants/api";
import {useDebounce} from "@hooks/useDebounce";
import type {OptionType} from "@models/common";
import SmartDropdown from "@components/admin/SmartDropdown";
import {useNavigate, useParams} from "react-router-dom";
import LoaderSpinner from "@components/admin/LoaderSpinner";
import ConfirmationModal from "@components/admin/ConfirmationModal";
// import {Label} from "recharts";

interface SpareFormData {
    spareName: string;
    spareCode: string;
    category: string;
    price: string;
    color: string;
    unit: string;
    description: string;
    minimumQty: string;
    leadTime: string;
    image: File | null;
}

const SpareEdit: FC = () => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const {token} = useSelector((state: RootState) => state.auth);
    const [units, setUnits] = useState<OptionType[]>([]);
    const [unitSearchInput, setUnitSearchInput] = useState<string>('');
    const debouncedUnitSearch = useDebounce(unitSearchInput, 500);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isSaving, setIsSaving] = useState<boolean>(false);
    const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
    const [formData, setFormData] = useState<SpareFormData>({
        spareName: '',
        spareCode: '',
        category: '',
        price: '',
        color: '',
        unit: '',
        description: '',
        minimumQty: '',
        leadTime: '',
        image: null
    });

    const navigate = useNavigate();
    const {id} = useParams<{id: string}>();

    const handleChange = (field: keyof SpareFormData) => (
        e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
    ) => {
        setFormData((prev) => ({...prev, [field]: e.target.value}));
    };

    const handleImageUpload = (
        e: ChangeEvent<HTMLInputElement>
    ) => {
        const file = e.target.files?.[0];

        if (!file) return;

        setFormData((prev) => ({
            ...prev,
            image: file,
        }));

        setImagePreview(
            URL.createObjectURL(file)
        );
    };

    // Fetch spare details by id
    useEffect(() => {
        const fetchSpareById = async () => {
            if (!id) return;
            const headers = {'Authorization': `Bearer ${token}`};
            try {
                setIsLoading(true);
                const response = await axios.get(`${Constants.SPARE_CONTROLLERS}/${id}`, {headers});
                const spare = response.data;
                console.log("Fetched spare details:", response.data);

                setFormData({
                    spareName: spare.spareName || '',
                    spareCode: spare.spareCode || '',
                    category: spare.category?._id || spare.category || '',
                    price: String(spare.price ?? ''),
                    color: spare.color || '',
                    unit: spare.unit?._id || spare.unit || '',
                    description: spare.description || '',
                    minimumQty: String(spare.minimumQty ?? ''),
                    leadTime: String(spare.leadTime ?? ''),
                    image: null
                });

                if (spare.unit) {
                    setUnits((prev) => {
                        const exists = prev.find((u) => u.id === (spare.unit._id || spare.unit));
                        if (exists) return prev;
                        return [...prev, {id: spare.unit._id || spare.unit, name: spare.unit.shortName || spare.unitName || ''}];
                    });
                }

                if (spare.spareImage) {
                    setImagePreview(`${Constants.BASE_URL}${spare.spareImage}`);
                }
            } catch (error) {
                console.error("Failed to fetch spare:", error);
                toast.error("Failed to load spare details.");
            } finally {
                setIsLoading(false);
            }
        };
        fetchSpareById();
    }, [id, token]);

    // Fetch UOM
    useEffect(() => {
        const fetchUnitsByQuery = async () => {
            const headers = {'Authorization': `Bearer ${token}`};
            try {
                const response = await axios.get(`${Constants.FETCH_PRODUCT_UNITS_URL}?search=${debouncedUnitSearch}`, {headers});
                const formattedUnits = response.data.data.map((unit: any) => ({
                    id: unit.id,
                    name: unit.shortName
                }));
                setUnits(formattedUnits);
            } catch (error) {
                console.error("Failed to fetch units:", error);
                toast.error("Failed to load required data for the form.");
            }
        }
        fetchUnitsByQuery();
    }, [debouncedUnitSearch]);

    const handleUpdate = async () => {
        if (!id) return;
        try {
            setIsSaving(true);
            const data = new FormData();

            data.append("spareName", formData.spareName);
            data.append("spareCode", formData.spareCode);
            data.append("category", formData.category);
            data.append("price", formData.price);
            data.append("color", formData.color);
            data.append("unit", formData.unit);
            data.append("description", formData.description);
            data.append("minimumQty", formData.minimumQty);
            data.append("leadTime", formData.leadTime);
            // IMPORTANT
            if (formData.image) {
                data.append("spareImage", formData.image);
            }

            await axios.put(`${Constants.SPARE_CONTROLLERS}/${id}`,
                data,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "multipart/form-data",
                    },
                }
            );
            toast.success("Spare updated successfully.");
            navigate("/admin/critical-spare-list");

        } catch (error) {
            console.error(
                "Failed to update spare:",
                error
            );

            toast.error(
                "Failed to update spare."
            );
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-10 flex justify-center">
                <LoaderSpinner />
            </div>
        );
    }

    return (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="p-6 space-y-6">
                <h1 className="text-2xl font-bold text-gray-950">Edit Spare</h1>

                {/* Spare Image */}
                <div>
                    <label className="block text-sm font-semibold text-gray-950 mb-2">Spare Image</label>
                    <div className="flex items-center gap-4">
                        <div
                            onClick={() => fileInputRef.current?.click()}
                            className="w-24 h-24 border-2 border-dashed border-gray-300 rounded-md flex items-center justify-center cursor-pointer hover:border-gray-400 transition-colors overflow-hidden bg-gray-50"
                        >
                            {imagePreview ? (
                                <img src={imagePreview} alt="Spare preview" className="w-full h-full object-cover" />
                            ) : (
                                <Upload className="text-gray-400" size={24} />
                            )}
                        </div>
                        <div>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="bg-[#6C5DD3] hover:bg-[#5a4bc0] text-white px-4 py-2 rounded-md text-sm font-medium transition-colors"
                            >
                                Upload Image
                            </button>
                            <p className="text-xs text-gray-500 mt-2">JPG, PNG or WEBP format, not exceeding 1MB.</p>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={handleImageUpload}
                                className="hidden"
                            />
                        </div>
                    </div>
                </div>

                {/* Row 1 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

                    <div>
                        <label className="block text-sm font-semibold text-gray-950 mb-1.5">
                            Spare Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={formData.spareName}
                            onChange={handleChange('spareName')}
                            className="border border-gray-300 rounded-md px-3 py-2 w-full text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-950 mb-1.5">Spare Code
                            <span className="text-red-500">*</span></label>
                        <input
                            type="text"
                            value={formData.spareCode}
                            onChange={handleChange('spareCode')}
                            className="border border-gray-300 rounded-md px-3 py-2 w-full text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-950 mb-1.5">
                            Category <span className="text-red-500">*</span>
                        </label>

                        <select
                            value={formData.category}
                            onChange={handleChange('category')}
                            className="border border-gray-300 rounded-md px-3 py-2 w-full text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        >
                            <option value="">Select category...</option>
                            <option value="Instruments">Instruments</option>
                            <option value="Machines">Machines</option>
                            <option value="Assets">Assets</option>
                            <option value="Jig/Fixture">Jig/Fixture</option>
                            <option value="Applicator">Applicator</option>
                            <option value="Equipment">Equipment</option>
                            <option value="Packing Items">Packing Items</option>
                        </select>
                    </div>
                </div>

                {/* Row 2 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                        <label className="block text-sm font-semibold text-gray-950 mb-1.5">
                            Price <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="number"
                            value={formData.price}
                            onChange={handleChange('price')}
                            className="border border-gray-300 rounded-md px-3 py-2 w-full text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-950 mb-1.5">Color</label>
                        <input
                            type="text"
                            value={formData.color}
                            onChange={handleChange('color')}
                            className="border border-gray-300 rounded-md px-3 py-2 w-full text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-950 mb-1.5">
                            UOM <span className="text-red-500">*</span>
                        </label>
                        <SmartDropdown
                            items={units}
                            value={unitSearchInput}
                            onChange={(value) => setUnitSearchInput(value)}
                            onSelect={(selected) => setFormData(prev => ({...prev, unit: (selected?.id || '') as string}))}
                            placeholder="Type to search unit..."
                            selectedItem={units.find(unit => unit.id === formData.unit) || null}
                        />
                    </div>
                </div>

                {/* Row 3 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                        <label className="block text-sm font-semibold text-gray-950 mb-1.5">Minimum Qty</label>
                        <input
                            type="number"
                            value={formData.minimumQty}
                            onChange={handleChange('minimumQty')}
                            className="border border-gray-300 rounded-md px-3 py-2 w-full text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-950 mb-1.5">Lead Time (days)</label>
                        <input
                            type="number"
                            value={formData.leadTime}
                            onChange={handleChange('leadTime')}
                            className="border border-gray-300 rounded-md px-3 py-2 w-full text-gray-950 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                    </div>
                </div>

                {/* Description */}
                <div>
                    <label className="block text-sm font-semibold text-gray-950 mb-1.5">Part Description</label>
                    <textarea
                        rows={4}
                        value={formData.description}
                        onChange={handleChange('description')}
                        className="border border-gray-300 rounded-md px-3 py-2 w-full text-gray-950 resize-y focus:outline-none focus:ring-2 focus:ring-purple-600"
                    />
                </div>
            </div>

            {/* Footer */}
            <div className="border-t border-gray-200 px-6 py-4 gap-2 flex justify-end">

                <span
                    className="bg-gray-400 hover:cursor-pointer disabled:opacity-60 text-white px-4 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors"
                    onClick={()=>navigate('/admin/critical-spare-list')}
                >
                    Back
                </span>
                <button
                    type="button"
                    onClick={() => setShowConfirmModal(true)}
                    disabled={isSaving}
                    className="bg-[#6C5DD3] hover:bg-[#5a4bc0] disabled:opacity-60 text-white px-4 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors"
                >
                    <Save size={16} /> {isSaving ? 'Saving...' : 'Update'}
                </button>
            </div>

            <ConfirmationModal
                isOpen={showConfirmModal}
                title="Confirm Action"
                message={
                    "Are you sure you want to update this product?"
                }
                confirmText={
                    "Update Product"
                }
                cancelText="Cancel"
                onConfirm={handleUpdate}
                onCancel={() => setShowConfirmModal(false)}
                isLoading={isSaving}
            />
        </div>
    );
};

export default SpareEdit;