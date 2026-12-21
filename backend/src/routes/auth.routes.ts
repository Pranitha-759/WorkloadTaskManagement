import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validator.middleware.js';
import {
  loginSchema,
  refreshTokenSchema,
  verifyOtpSchema,
  resendOtpSchema,
  visitorOtpRequestSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validators/schemas.js';

const router = Router();

router.post('/login', validateRequest({ body: loginSchema }), AuthController.login);
router.post('/login-otp', validateRequest({ body: loginSchema }), AuthController.loginWithOtp);
router.post('/verify-otp', validateRequest({ body: verifyOtpSchema }), AuthController.verifyOtp);
router.post('/resend-otp', validateRequest({ body: resendOtpSchema }), AuthController.resendOtp);
router.get('/google/status', AuthController.getGoogleAuthStatus);
router.get('/google', AuthController.startGoogleAuth);
router.get('/google/callback', AuthController.handleGoogleCallback);
router.post('/google/exchange', AuthController.exchangeGoogleSession);
router.post('/visitor-otp', validateRequest({ body: visitorOtpRequestSchema }), AuthController.requestVisitorOtp);
router.post('/visitor-verify', validateRequest({ body: verifyOtpSchema }), AuthController.verifyVisitorOtp);
router.post('/reviewer-demo', AuthController.reviewerDemoLogin);
router.get('/demo-users', AuthController.getDemoUsers);
router.post('/refresh', validateRequest({ body: refreshTokenSchema }), AuthController.refresh);
router.post('/logout', authenticate, AuthController.logout);
router.get('/me', authenticate, AuthController.getMe);
router.post('/change-password', authenticate, validateRequest({ body: changePasswordSchema }), AuthController.changePassword);
router.post('/forgot-password', validateRequest({ body: forgotPasswordSchema }), AuthController.forgotPassword);
router.post('/reset-password', validateRequest({ body: resetPasswordSchema }), AuthController.resetPassword);

export default router;

