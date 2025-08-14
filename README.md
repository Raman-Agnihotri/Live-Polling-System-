# Live Polling System

A real-time polling system built with React (frontend) and Express + Socket.io (backend).

## Features

### Teacher Features

- Create polls with custom questions and options
- Set time limits (30, 45, or 60 seconds)
- View live polling results
- See participant list and kick students
- View poll history

### Student Features

- Enter name to join the session
- Answer questions in real-time
- View live results after submission
- See final results when poll ends

## Quick Start

### Prerequisites

- Node.js (v16 or higher)
- npm

### Installation

1. **Start the Server**

   ```bash
   cd server
   npm install
   npm start
   ```

   Server will run on http://localhost:4000

2. **Start the Client**
   ```bash
   cd client
   npm install
   npm run dev
   ```
   Client will run on http://localhost:5174

## Testing the System

1. **Open Teacher Interface**

   - Go to http://localhost:5174/teacher
   - You should see "Connected" in green
   - Create a question with multiple options
   - Click "Ask Question"

2. **Open Student Interfaces**

   - Open multiple browser tabs/windows
   - Go to http://localhost:5174/student
   - Enter different names for each student
   - Students will see the question when teacher asks it
   - Students can select an answer and submit

3. **Watch Real-time Results**
   - Teacher sees live tally as students answer
   - Students see results after submitting
   - Final results shown to everyone when time expires or all answer

## Troubleshooting

- **Connection Issues**: Check browser console for socket connection errors
- **Port Conflicts**: Ensure ports 4000 and 5174 are available
- **CORS Errors**: Server is configured for localhost:5173 and localhost:5174

## File Structure

```
live-polling/
├── server/
│   ├── index.js          # Express + Socket.io server
│   └── package.json
└── client/
    ├── src/
    │   ├── App.jsx       # Main React app with routing
    │   ├── socket.js     # Socket.io client connection
    │   └── App.css       # Styles
    └── package.json
```

## Socket Events

### Client → Server

- `role:join` - Join as teacher or student
- `teacher:ask` - Teacher asks a new question
- `student:answer` - Student submits an answer
- `teacher:kick` - Teacher kicks a student
- `chat:message` - Send chat message

### Server → Client

- `participants:update` - Update participant list
- `poll:question` - New question for students
- `poll:tally` - Live results for teacher
- `poll:results` - Final results for everyone
- `system:kicked` - Student kicked notification


