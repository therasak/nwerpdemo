const multer = require("multer");
const path = require("path");
const fs = require("fs");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let folder = "products";

    if (file.fieldname === "spareImage") {
      folder = "spares";
    }

    const uploadDir = path.join(
      __dirname,
      `../uploads/${folder}`
    );

    // Create folder if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, {
        recursive: true,
      });
    }

    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const uniqueSuffix =
      Date.now() +
      "-" +
      Math.round(Math.random() * 1e9);

    cb(
      null,
      uniqueSuffix +
        path.extname(file.originalname)
    );
  },
});

const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024,
  },

  fileFilter: (req, file, cb) => {
    const allowedTypes =
      /jpeg|jpg|png|gif|webp/;

    const extname = allowedTypes.test(
      path
        .extname(file.originalname)
        .toLowerCase()
    );

    const mimetype = allowedTypes.test(
      file.mimetype
    );

    if (mimetype && extname) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Only image files are allowed"
        )
      );
    }
  },
});

module.exports = upload;