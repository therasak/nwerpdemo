import React, { useEffect, useRef, useState } from 'react';
import { Loader } from 'lucide-react';
import { useReactToPrint } from 'react-to-print';
import { useSelector } from 'react-redux';
import type { RootState } from '@store/index';
import Constants from '@constants/api';
import axios from 'axios';

interface ProcessStep {
  _id?: string;
  operation_no: string;
  step: string;
  operation_img: string;
}

type ProductData = {
  _id: string;
  name: string;
  code: string;
  model: string;
  supplier_part_number: string;
  category?: {
    category_name: string;
  };
};

interface Workflow {
  _id: string;
  final_good: string;
  product_code: string;
  process_steps: ProcessStep[];
  updatedById: {
    firstName?: string,
    lastName?: string
  }
}

interface ViewWorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
  workflowData: Workflow | null;
  productName: ProductData | null;
  isLoading?: boolean;
}

interface PageFormat {
  _id: string;
  moduleName: string;
  formatNo: string;
  formatDate: string;
  createdAt: string;
  isActive: boolean;
}

const ViewWorkflowModal: React.FC<ViewWorkflowModalProps> = ({
  isOpen,
  onClose,
  workflowData,
  productName,
  isLoading = false
}) => {
  if (!isOpen) return null;
  const API_URL = import.meta.env.VITE_API_BASE_URL;

  const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);
  const { token } = useSelector((state: RootState) => state.auth);
  const [pageFormat, setPageFormat] = useState<PageFormat>();

  useEffect(() => {
    fetchPageFormat();
  }, [token]);

  const fetchPageFormat = async () => {
    try {
      const res = await axios.get(
        `${Constants.GET_FORMAT_BY_MODULE_URL}/WORK FLOW`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setPageFormat(res.data.data);
    } catch (error) {
      console.error("Error fetching page format:", error);
    }
  };

  const componentRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: "Invoice",
    pageStyle: `
            @page {
            size: auto;
            margin: 5mm 5mm 2mm 2mm;
            }
            @page:first {
              margin: 2mm;
            }
    
            .page-break {
            page-break-before: always;
            }
        `,
  });

  return (
    <div className="fixed inset-0 backdrop-blur-sm bg-opacity-50 flex items-center overflow-scroll justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl h-full">

        {/* Header */}
        <div
          ref={componentRef}
          className="p-6  bg-white text-sm"
        // style={{borderCollapse: "collapse"}}
        >
          {/* HEADER SECTION */}
          <div className="border-b border-black">
            <div className="flex justify-between items-center bg-gray-100 px-2 py-2">
              <img
                src={systemSettings?.company?.siteLogo}
                alt="company logo"
                className="w-35 "
              />

              <h2 className="text-lg font-bold uppercase">
                Process Flow Diagram
              </h2>

              <div className="w-20" />
            </div>

            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <td className="border border-black p-2 font-medium">
                    Part Name
                  </td>
                  <td className="border border-black p-2 font-semibold">
                    {productName?.name}
                  </td>
                </tr>
                <tr>
                  <td className="border border-black p-2 font-medium">
                    Part Number
                  </td>
                  <td className="border border-black p-2 font-semibold">
                    {productName?.code}  /  {productName?.supplier_part_number}
                  </td>
                </tr>
                <tr>
                  <td className="border border-b-0 border-black p-2 font-medium">
                    Model
                  </td>
                  <td className="border border-b-0 border-black p-2 font-semibold">
                    {productName?.model}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* CONTENT SECTION */}
          <div className="mt-3">
            {isLoading ? (
              <div className="flex items-center justify-center py-6">
                <Loader className="h-6 w-6 animate-spin text-purple-600 mr-3" />
                <span className="text-gray-600">
                  Loading workflow...
                </span>
              </div>
            ) : !workflowData?.process_steps?.length ? (
              <div className="text-center py-6 border border-black">
                <p className="text-gray-500">
                  No steps found in this workflow
                </p>
              </div>
            ) : (
              <table className="w-full border-collapse border border-black">
                <thead className="bg-blue-200">
                  <tr>
                    <th className="border border-black p-2 text-left font-bold">
                      Operation No
                    </th>
                    <th className="border border-black p-2 text-left font-bold">
                      Operation Description
                    </th>
                    <th className="border border-black p-2 text-center font-bold">
                      Process Flow Diagram
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {workflowData.process_steps.map((item, index) => (
                    <tr
                      key={item._id ?? item.operation_no}
                      className={index % 2 === 0 ? "bg-white" : "bg-gray-50"}
                    >
                      <td className="border border-black p-2">
                        {item.operation_no}
                      </td>
                      <td className="border border-black p-2">
                        {item.step}
                      </td>
                      <td className="border border-black p-2 text-center">
                        <img
                          src={`${API_URL}${item.operation_img}`}
                          alt=""
                          className="w-10 h-10 mx-auto object-contain"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>

                <tfoot>
                  <tr className="border-b">
                    <th className="text-[10px] text-left pl-2 py-0.5" colSpan={2}>
                      FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                      {pageFormat?.formatDate
                        ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                        : ""}
                    </th>
                    <th className="text-[10px] text-right pr-2 py-0.5">Prepared By: {workflowData?.updatedById?.firstName}{" "}{workflowData?.updatedById?.lastName}</th>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

        </div>

        {/* Footer */}
        <div className="flex justify-between items-center gap-3 p-6 border-t border-gray-200">
          <span
            className="px-5 py-2.5 border bg-blue-600 text-white border-gray-300 rounded transition-colors cursor-pointer font-medium"
            onClick={handlePrint}
          >
            Print / Save
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2.5 border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors font-medium"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};

export default ViewWorkflowModal;
