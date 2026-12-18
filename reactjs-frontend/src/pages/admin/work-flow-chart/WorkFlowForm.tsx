import Constants from "@constants/api";
import type {RootState} from "@store/index";
import axios from "axios";
// import {Row} from "jspdf-autotable";
import {useEffect, useState, type FC} from "react";
import {useSelector} from "react-redux";
import {useNavigate} from "react-router";
import {toast} from "react-toastify";
import AsyncSelect from "react-select/async";

type RowData = {
    operation_no: number;
    step: string;
    operation_img?: File | string | null;
    image_preview?: string;
    operationType: number; // 0 for production, 1 for testing
    stepType?: string;
};

type WorkFlowFormProps = {
    id?: string;
    initialSteps?: Array<{
        operation_no?: number;
        step: string;
        operation_img?: string;
        operationType?: number;
    }>;
    product_code?: string;
};

interface UserOptions {
    updatedById: string;
    firstName: string;
    lastName: string;
}

const WorkFlowForm: FC<WorkFlowFormProps> = ({
    id,
    initialSteps = [],
    product_code,
}) => {
    const navigate = useNavigate();
    const {token, user} = useSelector((state: RootState) => state.auth);
    const API_URL = import.meta.env.VITE_API_BASE_URL;

    // Separate states for production flow (operationType: 0) and testing flow (operationType: 1)
    const [productionRows, setProductionRows] = useState<RowData[]>(
        initialSteps.length > 0
            ? initialSteps
                .filter(step => step.operationType === 0)
                .map((step, index) => ({
                    operation_no: step?.operation_no || index + 1,
                    step: step.step,
                    operation_img: step.operation_img || null,
                    image_preview: step.operation_img || "",
                    operationType: 0,
                }))
            : [
                {
                    operation_no: 1,
                    step: "",
                    stepType: "",
                    operation_img: null,
                    image_preview: "",
                    operationType: 0,
                },
            ]
    );

    const [testingRows, setTestingRows] = useState<RowData[]>(
        initialSteps.length > 0
            ? initialSteps
                .filter(step => step.operationType === 1)
                .map((step, index) => ({
                    operation_no: step?.operation_no || index + 1,
                    step: step.step,
                    operation_img: step.operation_img || null,
                    image_preview: step.operation_img || "",
                    operationType: 1,
                }))
            : [
                {
                    operation_no: 1,
                    step: "",
                    operation_img: null,
                    image_preview: "",
                    operationType: 1,
                },
            ]
    );

    const [selectedUser, setSelectedUser] = useState<UserOptions | null>(null);
    const [openStepDropdown, setOpenStepDropdown] = useState<number | null>(null);

    useEffect(() => {
        if (id) {
            fetchWorkflow();
        }
    }, [id]);

    const fetchWorkflow = async () => {
        try {
            const res = await axios.get(`${Constants.GET_WORKFLOW_DATA}/${id}`, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const data = res.data?.data;
            const steps = data?.process_steps ?? [];

            if (data?.updatedById) {
                try {
                    const userResponse = await axios.get(`${Constants.FETCH_USER_BY_ID_URL}/${data.updatedById._id}`, {
                        headers: {'Authorization': `Bearer ${token}`}
                    });

                    if (userResponse.data.data) {
                        const userData = userResponse.data.data;

                        const selectedUserData: UserOptions = {
                            updatedById: userData.id,
                            firstName: userData.firstName || '',
                            lastName: userData.lastName || ''
                        };
                        setSelectedUser(selectedUserData);
                    }

                } catch (error) {
                    console.error('Error fetching user details:', error);
                    // Fallback: set basic user info if fetch fails
                    const fallbackUser: UserOptions = {
                        updatedById: user?.id,
                        firstName: '',
                        lastName: 'User'
                    };
                    setSelectedUser(fallbackUser);
                }
            }
            // console.log("Fetched workflow steps:", steps);

            if (steps.length > 0) {
                // Separate production (operationType: 0) and testing (operationType: 1) steps
                const productionSteps = steps.filter(
                    (s: {operationType: number}) => s.operationType === 0
                );
                const testingSteps = steps.filter(
                    (s: {operationType: number}) => s.operationType === 1
                );

                setProductionRows(
                    productionSteps.length > 0
                        ? productionSteps.map(
                            (s: {operation_no?: number; step: string; operation_img?: string; operationType: number}, index: number) => ({
                                operation_no: s.operation_no || index + 1,
                                step: s.step,
                                operation_img: s.operation_img || null,
                                image_preview: s.operation_img || "",
                                operationType: 0,
                            })
                        )
                        : [{
                            operation_no: 1,
                            step: "",
                            operation_img: null,
                            image_preview: "",
                            operationType: 0,
                        }]
                );

                setTestingRows(
                    testingSteps.length > 0
                        ? testingSteps.map(
                            (s: {operation_no?: number; step: string; operation_img?: string; operationType: number}, index: number) => ({
                                operation_no: s.operation_no || index + 1,
                                step: s.step,
                                operation_img: s.operation_img || null,
                                image_preview: s.operation_img || "",
                                operationType: 1,
                            })
                        )
                        : [{
                            operation_no: 1,
                            step: "",
                            operation_img: null,
                            image_preview: "",
                            operationType: 1,
                        }]
                );
            }
        } catch (error) {
            console.error("Error fetching workflow:", error);
            toast.error("Failed to load workflow");
        }
    };

    // Add useEffect to auto-select current user on component mount
    useEffect(() => {
        if (user) {
            // Format the current user as a UserOptions object
            const currentUser: UserOptions = {
                updatedById: user._id || user.id,
                firstName: user.firstName || '',
                lastName: user.lastName || '',
            };

            setSelectedUser(currentUser);
            // setFormData(prev => ({
            //     ...prev,
            //     updatedById: user._id || user.id,
            //     firstName: user.firstName || '',
            //     lastName: user.lastName || '',
            // }));
        }
    }, [user]); // Run when user data is available

    // Load user options for AsyncSelect
    const loadUserOptions = async (inputValue: string): Promise<UserOptions[]> => {
        if (!inputValue) return [];

        try {
            const response = await axios.get(`${Constants.GET_RECENT_USERS_WITH_SEARCH_URL}`, {
                params: {search: inputValue, limit: 100, page: 1},
                headers: {'Authorization': `Bearer ${token}`}
            });

            return response.data.data.map((user: any) => ({
                updatedById: user.userId,
                firstName: user.firstName,
                lastName: user.lastName
            }));
        } catch (error) {
            console.error("Error fetching Users:", error);
            return [];
        }
    };

    // Handle user selection change
    const handleUserChange = (selectedOption: UserOptions | null) => {
        setSelectedUser(selectedOption);
        // setFormData(prev => ({
        //     ...prev,
        //     updatedById: selectedOption?.updatedById || user?.id || user?._id || '',
        // }));
    };

    // Add new row to production flow
    const handleAddProductionRow = () => {
        const nextOpNo = productionRows.length + 1;
        setProductionRows([
            ...productionRows,
            {
                operation_no: nextOpNo,
                step: "",
                operation_img: null,
                image_preview: "",
                operationType: 0,
            },
        ]);
    };

    // Add new row to testing flow
    const handleAddTestingRow = () => {
        const nextOpNo = testingRows.length + 1;
        setTestingRows([
            ...testingRows,
            {
                operation_no: nextOpNo,
                step: "",
                operation_img: null,
                image_preview: "",
                operationType: 1,
            },
        ]);
    };

    const testingStepOptions = ["Testing", "Final Inspection", "Packing"];

    const getAvailableStepOptions = (currentIndex: number) => {
        const usedSteps = testingRows
            .filter((_, i) => i !== currentIndex)
            .map((r) => r.step);
        return testingStepOptions.filter((opt) => !usedSteps.includes(opt));
    };

    // Delete row from production flow
    const handleDeleteProductionRow = (index: number) => {
        if (productionRows.length > 1) {
            const newRows = productionRows.filter((_, i) => i !== index);
            const renumberedRows = newRows.map((row, idx) => ({
                ...row,
                operation_no: idx + 1,
            }));
            setProductionRows(renumberedRows);
        }
    };

    // Delete row from testing flow
    const handleDeleteTestingRow = (index: number) => {
        if (testingRows.length > 1) {
            const newRows = testingRows.filter((_, i) => i !== index);
            const renumberedRows = newRows.map((row, idx) => ({
                ...row,
                operation_no: idx + 1,
            }));
            setTestingRows(renumberedRows);
        }
    };

    // Update operation number for production
    const handleProductionOpNoChange = (index: number, value: string) => {
        const numValue = parseInt(value);
        if (!isNaN(numValue)) {
            const newRows = [...productionRows];
            newRows[index].operation_no = numValue;
            setProductionRows(newRows);
        }
    };

    // Update operation number for testing
    const handleTestingOpNoChange = (index: number, value: string) => {
        const numValue = parseInt(value);
        if (!isNaN(numValue)) {
            const newRows = [...testingRows];
            newRows[index].operation_no = numValue;
            setTestingRows(newRows);
        }
    };

    // Update step value for production
    const handleProductionStepChange = (index: number, value: string) => {
        const newRows = [...productionRows];
        newRows[index].step = value;
        setProductionRows(newRows);
    };

    // Update step value for testing
    const handleTestingStepChange = (index: number, value: string) => {
        const newRows = [...testingRows];
        newRows[index].step = value;
        setTestingRows(newRows);
    };

    // Handle image upload for production
    const handleProductionImageUpload = (index: number, file: File) => {
        const newRows = [...productionRows];
        newRows[index].operation_img = file;
        const previewUrl = URL.createObjectURL(file);
        newRows[index].image_preview = previewUrl;
        setProductionRows(newRows);
    };

    // Handle image upload for testing
    const handleTestingImageUpload = (index: number, file: File) => {
        const newRows = [...testingRows];
        newRows[index].operation_img = file;
        const previewUrl = URL.createObjectURL(file);
        newRows[index].image_preview = previewUrl;
        setTestingRows(newRows);
    };

    // Remove image for production
    const handleRemoveProductionImage = (index: number) => {
        const newRows = [...productionRows];
        if (newRows[index].image_preview && newRows[index].image_preview.startsWith('blob:')) {
            URL.revokeObjectURL(newRows[index].image_preview!);
        }
        newRows[index].operation_img = null;
        newRows[index].image_preview = "";
        setProductionRows(newRows);
    };

    // Remove image for testing
    const handleRemoveTestingImage = (index: number) => {
        const newRows = [...testingRows];
        if (newRows[index].image_preview && newRows[index].image_preview.startsWith('blob:')) {
            URL.revokeObjectURL(newRows[index].image_preview!);
        }
        newRows[index].operation_img = null;
        newRows[index].image_preview = "";
        setTestingRows(newRows);
    };

    // Handle form submission
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Combine all rows from both tables
        const allRows = [...productionRows, ...testingRows];

        // Validate rows
        const validRows = allRows.filter(
            (row) => row.operation_no > 0 && row.step.trim() !== ""
        );

        if (validRows.length === 0) {
            toast.error("At least one complete step is required");
            return;
        }

        try {
            const formData = new FormData();
            formData.append("final_good", id || "");
            formData.append("product_code", product_code || "");
            formData.append("updatedById", selectedUser?.updatedById || user?._id || user?.id || "");

            // Create steps data with operationType
            const stepsData = allRows.map((row) => ({
                operation_no: row.operation_no,
                step: row.step,
                operationType: row.operationType,
                ...(typeof row.operation_img === 'string' && row.operation_img ? {
                    operation_img: row.operation_img
                } : {})
            }));

            formData.append("process_steps", JSON.stringify(stepsData));

            // Add image files
            allRows.forEach((row, index) => {
                if (row.operation_img instanceof File) {
                    formData.append(`operation_img_${index}`, row.operation_img);
                }
            });

            const response = await axios.post(Constants.CREATE_WORKFLOW_URL, formData, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "multipart/form-data",
                },
            });

            toast.success(response.data.message || "Workflow saved successfully");
            navigate("/admin/work-flow-chart");
        } catch (error: any) {
            console.error("Error creating workflow:", error);
            if (error.response) {
                toast.error(error.response.data.message || "Failed to create workflow");
            } else {
                toast.error("Failed to create workflow");
            }
        }
    };

    // Clean up object URLs on unmount
    useEffect(() => {
        return () => {
            [...productionRows, ...testingRows].forEach((row) => {
                if (row.image_preview && row.image_preview.startsWith("blob:")) {
                    URL.revokeObjectURL(row.image_preview);
                }
            });
        };
    }, []);

    // Table component to avoid code duplication
    const renderTable = (
        title: string,
        rows: RowData[],
        onAddRow: () => void,
        onDeleteRow: (index: number) => void,
        onOpNoChange: (index: number, value: string) => void,
        onStepChange: (index: number, value: string) => void,
        onImageUpload: (index: number, file: File) => void,
        onRemoveImage: (index: number) => void
    ) => (
        <div className="bg-white rounded-lg border border-gray-200 mb-8">
            <div className="p-4">
                <h3 className="text-lg font-semibold mb-4">{title}</h3>
                <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                    <thead className="bg-gray-950 text-white">
                        <tr>
                            <th className="p-3 text-left text-sm font-semibold rounded-tl-md">
                                S.no
                            </th>
                            <th className="p-3 w-[150px] text-left text-sm font-semibold">
                                Operation No
                            </th>
                            <th className="p-3 text-left text-sm font-semibold">Step</th>
                            <th className="p-3 text-center text-sm font-semibold">
                                Operation Image
                            </th>
                            <th className="p-3 text-left text-sm font-semibold rounded-tr-md">
                                Action
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, index) => (
                            <tr key={index} className="bg-white text-gray-950 border-b">
                                <td className="p-3">{index + 1}</td>
                                <td className="p-3">
                                    <input
                                        type="number"
                                        value={row.operation_no}
                                        // disabled={row.operationType === 1} // Disable editing operation_no for testing flow
                                        onChange={(e) => onOpNoChange(index, e.target.value)}
                                        className="p-1 w-[100px] border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-purple-500"
                                        placeholder="e.g., 1"
                                    />
                                </td>
                                <td className="p-3">
                                    {row.operationType === 1 ? (
                                        <div className="relative">
                                            <input
                                                type="text"
                                                value={row.step}
                                                onChange={(e) => {
                                                    const newRows = [...testingRows];
                                                    newRows[index].step = e.target.value;
                                                    setTestingRows(newRows);
                                                }}
                                                onFocus={() => setOpenStepDropdown(index)}
                                                onBlur={() => {
                                                    // slight delay so the click on an option registers first
                                                    setTimeout(() => setOpenStepDropdown(null), 150);
                                                }}
                                                placeholder="Select or type a step"
                                                className="w-full p-2 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-purple-500"
                                            />

                                            {openStepDropdown === index && (
                                                <ul className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded shadow-md max-h-40 overflow-y-auto">
                                                    {getAvailableStepOptions(index).length > 0 ? (
                                                        getAvailableStepOptions(index).map((opt) => (
                                                            <li
                                                                key={opt}
                                                                onMouseDown={() => {
                                                                    // onMouseDown fires before onBlur, so selection works
                                                                    const newRows = [...testingRows];
                                                                    newRows[index].step = opt;
                                                                    setTestingRows(newRows);
                                                                    setOpenStepDropdown(null);
                                                                }}
                                                                className="px-3 py-2 text-sm cursor-pointer hover:bg-purple-50 hover:text-purple-700"
                                                            >
                                                                {opt}
                                                            </li>
                                                        ))
                                                    ) : (
                                                        <li className="px-3 py-2 text-sm text-gray-400">
                                                            No more preset options — keep typing for custom
                                                        </li>
                                                    )}
                                                </ul>
                                            )}
                                        </div>
                                    ) : (
                                        <input
                                            value={row.step}
                                            onChange={(e) => onStepChange(index, e.target.value)}
                                            className="w-full p-1 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-purple-500"
                                            placeholder="Enter production step"
                                        />
                                    )}
                                </td>
                                <td className="p-3 text-center">
                                    <div className="flex flex-col items-center justify-center space-y-2">
                                        {row.image_preview ? (
                                            <div className="relative">
                                                <img
                                                    src={
                                                        row.image_preview.startsWith("blob:")
                                                            ? row.image_preview
                                                            : `${API_URL}${row.image_preview}`
                                                    }
                                                    alt={`Operation ${row.operation_no}`}
                                                    className="w-10 h-10 object-cover rounded border border-gray-300"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => onRemoveImage(index)}
                                                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-red-600"
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ) : (
                                            <label className="cursor-pointer">
                                                <input
                                                    type="file"
                                                    accept="image/*,.jpg,.jpeg,.png"
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) {
                                                            onImageUpload(index, file);
                                                        }
                                                    }}
                                                    className="hidden"
                                                />
                                                <div className="w-10 h-10 border-2 border-dashed border-gray-300 rounded flex items-center justify-center text-gray-500 hover:border-purple-500 hover:text-purple-500">
                                                    <span className="text-2xl">+</span>
                                                </div>
                                            </label>
                                        )}
                                    </div>
                                </td>
                                <td className="p-3">
                                    <button
                                        type="button"
                                        onClick={() => onDeleteRow(index)}
                                        className="text-red-500 text-sm hover:text-red-700 font-medium px-3 py-1 border border-red-300 rounded hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                        disabled={rows.length === 1}
                                    >
                                        Delete
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {/* Add New Row */}
                <div className="p-4 flex">
                    <button
                        type="button"
                        onClick={onAddRow}
                        className="flex items-center text-sm text-purple-600 font-semibold hover:text-purple-800"
                    >
                        <span className="mr-1">+</span> Add New Row
                    </button>
                </div>
            </div>
        </div>
    );

    return (
        <form className="space-y-4 bg-white mt-6 rounded-lg" onSubmit={handleSubmit}>
            <h2 className="text-2xl font-bold mb-6">
                {id ? `Edit Workflow` : "Create New Workflow"}
            </h2>

            {/* Production Flow Table - operationType: 0 */}
            {renderTable(
                "Production Flow",
                productionRows,
                handleAddProductionRow,
                handleDeleteProductionRow,
                handleProductionOpNoChange,
                handleProductionStepChange,
                handleProductionImageUpload,
                handleRemoveProductionImage
            )}

            {/* Testing Flow Table - operationType: 1 */}
            {renderTable(
                "Testing Flow",
                testingRows,
                handleAddTestingRow,
                handleDeleteTestingRow,
                handleTestingOpNoChange,
                handleTestingStepChange,
                handleTestingImageUpload,
                handleRemoveTestingImage
            )}

            {/* User */}
            <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                    User
                </label>
                <AsyncSelect
                    cacheOptions
                    loadOptions={loadUserOptions}
                    defaultOptions
                    value={selectedUser}
                    onChange={handleUserChange}
                    placeholder="Search and select user..."
                    isClearable
                    noOptionsMessage={({inputValue}) =>
                        inputValue ? "No users found" : "Type to search users"
                    }
                    getOptionLabel={(option) => `${option.firstName} ${option.lastName}`}
                    getOptionValue={(option) => option.updatedById}
                    className="react-select-container w-sm"
                    classNamePrefix="react-select"
                    styles={{
                        control: (base) => ({
                            ...base,
                            borderColor: '#d1d5db',
                            boxShadow: "none",
                            '&.react-select__control--is-focused': {
                                borderColor: '#7539ff',
                                borderWidth: "3px",
                            },
                            borderRadius: "8px",
                            minHeight: "41px",
                        })
                    }}
                />
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end space-x-4 pt-6">
                <button
                    type="button"
                    onClick={() => navigate("/admin/work-flow-chart")}
                    className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    className="px-6 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700"
                >
                    {id ? "Update" : "Submit"}
                </button>
            </div>
        </form>
    );
};

export default WorkFlowForm;