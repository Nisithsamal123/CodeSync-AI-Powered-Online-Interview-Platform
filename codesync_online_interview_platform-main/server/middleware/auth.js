const jwt = require('jsonwebtoken');
const User = require('../models/User');


// const auth = (req, res, next) => {
//   try {
//     const token = req.header('Authorization')?.replace('Bearer ', '');

//     if (!token) {
//       return res.status(401).json({
//         message: 'No token, authorization denied'
//       });
//     }

//     const decoded = jwt.verify(token, process.env.JWT_SECRET);

//     req.user = decoded;

//     next();

//   } catch (error) {
//     return res.status(401).json({
//       message: 'Token is not valid'
//     });
//   }
// };

const auth = async (req, res, next) => {
  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");

    if (!token) {
      return res.status(401).json({
        message: "No token, authorization denied",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.userId).select("-password");

    if (!user) {
      return res.status(401).json({
        message: "User not found",
      });
    }

    req.user = decoded;
    req.userData = user;   // ✅ This is the missing line

    next();
  } catch (error) {
    return res.status(401).json({
      message: "Token is not valid",
    });
  }
};
// Optional auth middleware
const optionalAuth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      const user = await User.findById(decoded.userId)
        .select('-password');

      if (user && user.isActive) {
        req.user = decoded;
        req.userData = user;
      }
    }

    next();

  } catch (error) {
    next();
  }
};


// Role authorization
const authorize = (...roles) => {
  return (req, res, next) => {

    if (!req.userData) {
      return res.status(401).json({
        message: 'Authentication required'
      });
    }

    if (!roles.includes(req.userData.role)) {
      return res.status(403).json({
        message: 'Access denied'
      });
    }

    next();
  };
};


module.exports = {
  auth,
  optionalAuth,
  authorize
};