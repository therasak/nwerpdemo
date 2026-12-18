const multer = require('multer');
const path = require('path');

/* =======================
   EXISTING — Products
======================= */
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/products/');
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1e9) + ext;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPG, PNG, and WEBP are allowed.'));
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
});

const uploadProductFields = upload.fields([
  { name: 'product_image',  maxCount: 1  },
  { name: 'gallery_images', maxCount: 10 }
]);

/* =======================
   NEW — Tools / Assets / Machines
   - image        → uploads/tools/
   - documentAttach → uploads/tools/documents/
   Accepts images + documents (pdf, doc, xls)
======================= */
const toolsStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    if (file.fieldname === 'documentAttach') {
      cb(null, 'uploads/tools/documents/');
    } else {
      cb(null, 'uploads/tools/');
    }
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1e9) + ext;
    cb(null, uniqueName);
  }
});

const toolsFileFilter = (req, file, cb) => {
  const imageTypes    = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const documentTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',       // .xlsx
  ];

  const allowed = [...imageTypes, ...documentTypes];

  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Allowed: JPG, PNG, WEBP, PDF, DOC, DOCX, XLS, XLSX'));
  }
};

const toolsUpload = multer({
  storage: toolsStorage,
  fileFilter: toolsFileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB (documents can be larger)
});

// For request tool (image only — single)
const uploadToolSingle = toolsUpload.single('image');

// For accept form (image + document)
const uploadToolFields = toolsUpload.fields([
  { name: 'image',          maxCount: 1 },
  { name: 'documentAttach', maxCount: 1 }
]);

module.exports = {
  uploadProductFields,  // existing — untouched
  uploadToolSingle,     // for requestTool / requestAsset / requestMachine routes
  uploadToolFields,     // for acceptPendingRequest route
};