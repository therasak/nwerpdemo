import Modal from "@components/admin/Modal";

interface QualityHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: any | null;
  loading?: boolean;
}

export default function QualityHistoryModal({
  isOpen,
  onClose,
  data,
  loading,
}: QualityHistoryModalProps) {
  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quality Test History"
      size="3xl"
    >
      {loading || !data ? (
        <div className="p-6 text-center text-gray-500">
          Loading quality history...
        </div>
      ) : (
        <>
          {/* Header Info */}
          <div className="p-4 bg-gray-50 border rounded-md">
            <div className="font-semibold text-gray-950">
              Purchase ID: {data.purchaseOrderId}
            </div>
            <div className="text-sm text-gray-600">
              Tested Items: {data.history.length}
            </div>
          </div>

          {/* History Table */}
          <div className="mt-4 overflow-x-auto border rounded-md">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b">
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Item</th>
                  <th className="px-3 py-2 text-center">Pass</th>
                  <th className="px-3 py-2 text-center">Fail</th>
                  <th className="px-3 py-2 text-center">Pending</th>
                  <th className="px-3 py-2 text-center">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((h: any) => (
                  <tr
                    key={h._id}
                    className="border-b hover:bg-gray-50"
                  >
                    <td className="px-3 py-2 text-gray-600">
                      {new Date(h.testDate).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 capitalize">
                      {h.itemName}
                    </td>
                    <td className="px-3 py-2 text-center text-green-600 font-medium">
                      {h.pass}
                    </td>
                    <td className="px-3 py-2 text-center text-red-600 font-medium">
                      {h.fail}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {h.pending}
                    </td>
                    <td className="px-3 py-2 text-center text-gray-600">
                      {h.quantity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
