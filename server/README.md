SYNQ — Real-Time Messaging, Chat & Calling Application

SYNQ is a full-stack real-time messaging, chat, and calling web application built with React + Vite on the frontend (clinet), Node.js + Express.js + Socket.IO + MongoDB (Mongoose) on the backend (server), and Cloudinary for media and avatar storage. The frontend is hosted on Vercel and the backend runs on Render.

It is designed so that anyone reading this README.md can understand what SYNQ offers, how its HTTP and Socket.IO flows work, what each folder and file is responsible for, and jump straight into the right file when inspecting, debugging, or extending the codebase. Calling functionality and socket token synchronization issues have been resolved so real-time chat and calls work reliably across sessions.

------------------------------------------------------------

1. What SYNQ Has & What It Does

Core Messaging, Chat & Calling Features
- Authentication & Role Access: User registration/login with JWT authentication, protected REST routes, and role-based access (user / admin) via auth and admin middlewares.
- 1:1 & Group Conversations: Start or reuse direct/private conversations, create group chats, manage group members, and send/load message history.
- Audio, Video & Group Calls: Real-time calling support (including 1:1 and group call flows) alongside call history/logs in chat so users can place and return calls seamlessly.
- Messages, Emojis, Photos & Media Sharing:
  - Send text messages, emojis, stickers, and media attachments (such as photos, videos, audio, and documents).
  - Upload chat media/files via Multer and stream to Cloudinary (synq_chat_media) with signature validation and automatic retry handling for transient upstream errors.
  - Upload profile avatars to synq_avatars, verify asset placement on Cloudinary, update MongoDB user records, and delete the previous avatar asset only after the new update succeeds.
  - Generate custom framed stickers (512x512 composition via Sharp) and store/fetch user stickers.
- Real-Time Socket Communication: Authenticated Socket.IO connections, room-based message delivery, live typing indicators, online/offline presence tracking, and per-conversation unread count updates.
- Time Capsules & Scheduled Jobs: Support scheduled/time-capsule message flows alongside background jobs/schedulers and media cleanup tasks.
- Admin, Reviews & App Settings: Administrative routes/controllers, user moderation fields (suspension/block history), reviews, and persistent application settings (AppSetting).
- Launch Cleanup Utility: A CLI cleanup utility (server/src/scripts/cleanForLaunch.js) that supports dry-run previews and removes test records while preserving the admin account and AppSetting.

------------------------------------------------------------

2. How SYNQ Works (End-to-End Flows)

A. HTTP + REST API Flow
1. Client Request: React views/services (clinet/src) send authenticated requests (Bearer token and/or cookie/credentials as configured in the Axios client) to /api/... routes.
2. Middleware Chain: Express (server/src/app.js) runs request parsing, CORS, validation (validators/), authentication (authMiddleware.js), and role checks (adminMiddleware.js).
3. Controller -> Service -> Model:
   - Controllers (controllers/) parse HTTP input, invoke business logic, and format responses via utils/apiResponse.js.
   - Services (services/) handle database queries, chat/message/notification rules, and Cloudinary uploads/deletions.
   - Models (models/) define Mongoose schemas (User, Conversation, Message, Sticker, TimeCapsule, Review, AppSetting).
4. Centralized Error Handling: Errors pass through middleware/errorMiddleware.js for consistent API error responses.

B. Real-Time Socket.IO Flow
1. Socket Connection & Auth: The client connects to the Socket.IO server (server/src/server.js -> sockets/socketHandler.js) using the authenticated user's token and credentials.
2. Room Joining: Users join rooms tied to their active conversations so real-time messages, call events, and updates only reach relevant participants.
3. Live Events:
   - Messages & Calls (sockets/messageHandler.js & sockets/socketHandler.js): Persists messages through the backend flow, broadcasts new messages and real-time events to room members, and supports live calling/signaling flows.
   - Presence & Typing (sockets/presenceHandler.js): Broadcasts online/offline status and short-lived typing indicators, while updating read/unread state when a chat is opened.

C. Profile Avatar Upload Flow
1. User picks an image file in the profile UI (clinet/src/components/common/ProfileCard.jsx).
2. Upload service sends FormData (file + folder: "synq_avatars") to POST /api/upload/media.
3. uploadController.js validates the file signature, streams it via a stream factory through cloudinaryService.js into synq_avatars (retrying transient 502/503/504 responses), and cleans up the local temp file.
4. Client calls PUT /api/upload/avatar with avatarUrl and avatarPublicId.
5. updateProfileAvatar verifies the asset on Cloudinary belongs to synq_avatars, saves the new URL and public ID on User, and deletes the old Cloudinary avatar afterward.

------------------------------------------------------------

3. Exact Project Structure & Where to Look

synq/
├── clinet/                                # Frontend (React + Vite)
│   └── src/
│       ├── assets/                        # Static brand assets (Synq Chat Sync Logo.png)
│       └── components/
│           └── common/                    # Shared UI components (Loader.jsx, Loader.css)
│
├── server/                                # Backend (Node.js + Express + Socket.IO + MongoDB)
│   └── src/
│       ├── config/
│       │   ├── cloudinary.js              # Cloudinary SDK initialization
│       │   └── db.js                      # MongoDB (Mongoose) connection setup
│       ├── constants/
│       │   ├── messageTypes.js            # Supported message type constants
│       │   └── roles.js                   # User/admin role constants
│       ├── controllers/
│       │   ├── adminController.js         # Admin actions & moderation handlers
│       │   ├── authController.js          # Register, login & session handlers
│       │   ├── chatController.js          # 1:1 conversation creation & listing
│       │   ├── groupController.js         # Group creation & member management
│       │   ├── messageController.js       # Sending messages & loading history
│       │   ├── reviewController.js        # Review creation & retrieval
│       │   ├── timeCapsuleController.js   # Time capsule creation & retrieval
│       │   ├── uploadController.js        # Media streaming, avatar update & custom stickers
│       │   └── userController.js          # User search, profile & preferences
│       ├── jobs/
│       │   ├── mediaCleanup.js            # Cleanup job for expired/temporary media
│       │   ├── timeCapsuleJob.js          # Time capsule processing logic
│       │   └── timeCapsuleScheduler.js    # Cron/interval scheduler for time capsules
│       ├── middleware/
│       │   ├── adminMiddleware.js         # Restricts routes to admin users
│       │   ├── authMiddleware.js         # Verifies JWT & attaches req.user
│       │   └── errorMiddleware.js         # Global Express error handler
│       ├── models/
│       │   ├── AppSetting.js              # Global application settings schema
│       │   ├── Conversation.js            # Private & group conversation schema
│       │   ├── Message.js                 # Chat message schema
│       │   ├── Review.js                  # Review schema
│       │   ├── Sticker.js                 # Custom user sticker schema
│       │   ├── TimeCapsule.js             # Time capsule schema
│       │   └── User.js                    # User profile, auth, presence & moderation schema
│       ├── routes/
│       │   ├── adminRoutes.js             # /api/admin routes
│       │   ├── authRoutes.js              # /api/auth routes
│       │   ├── chatRoutes.js              # /api/chats routes
│       │   ├── groupRoutes.js             # /api/groups routes
│       │   ├── messageRoutes.js           # /api/messages routes
│       │   ├── reviewRoutes.js            # /api/reviews routes
│       │   ├── timeCapsuleRoutes.js       # /api/time-capsules routes
│       │   ├── uploadRoutes.js            # /api/upload routes
│       │   └── userRoutes.js              # /api/users routes
│       ├── scripts/
│       │   ├── cleanForLaunch.js          # One-time test-data cleanup script (dry-run supported)
│       │   └── makeAdmin.js               # Utility script to promote a user to admin
│       ├── services/
│       │   ├── adminService.js            # Admin business logic
│       │   ├── chatService.js             # Conversation queries & rules
│       │   ├── cloudinaryService.js       # Stream/buffer uploads, retries, deletion & sticker composition
│       │   ├── messageService.js          # Message persistence & retrieval logic
│       │   ├── notificationService.js     # Unread/notification state helpers
│       │   └── uploadService.js           # Upload helper/service logic
│       ├── sockets/
│       │   ├── messageHandler.js          # Real-time message socket events
│       │   ├── presenceHandler.js         # Online status & typing socket events
│       │   └── socketHandler.js           # Socket.IO server initialization & room wiring
│       ├── utils/
│       │   ├── apiResponse.js             # Standardized JSON response helper
│       │   ├── generateToken.js           # JWT token generator
│       │   └── generateUsername.js        # Unique username generator
│       ├── validators/
│       │   ├── authValidator.js           # Auth payload validation rules
│       │   └── messageValidator.js        # Message payload validation rules
│       ├── app.js                         # Express middleware & route registration
│       └── server.js                      # HTTP server, DB/Cloudinary startup & Socket.IO attach
│
└── README.md
