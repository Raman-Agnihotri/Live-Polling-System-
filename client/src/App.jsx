import { BrowserRouter, Routes, Route, Link, useNavigate } from 'react-router-dom'
import './App.css'
import { socket } from './socket'
import { useEffect, useMemo, useState, useRef } from 'react'

function Landing() {
	const navigate = useNavigate()
	const [selectedRole, setSelectedRole] = useState(null)
	
	return (
		<div className="wrapper landing">
			<div className="badge">+ Intervue Poll</div>
			<h1>Welcome to the <b>Live Polling System</b></h1>
			<p className="sub">Please select the role that best describes you to begin using the live polling system</p>
			<div className="cards">
				<button 
					className={`card ${selectedRole === 'student' ? 'selected' : ''}`} 
					onClick={() => setSelectedRole('student')}
				>
					<div className="card-title">I'm a Student</div>
					<div className="card-desc">Lorem Ipsum is simply dummy text of the printing and typesetting industry</div>
				</button>
				<button 
					className={`card ${selectedRole === 'teacher' ? 'selected' : ''}`} 
					onClick={() => setSelectedRole('teacher')}
				>
					<div className="card-title">I'm a Teacher</div>
					<div className="card-desc">Submit answers and view live poll results in real-time.</div>
				</button>
			</div>
			<button 
				className="primary" 
				onClick={() => selectedRole && navigate(`/${selectedRole}`)}
				disabled={!selectedRole}
			>
				Continue
			</button>
		</div>
	)
}

function Timer({ endTime, onExpire }) {
	const [timeLeft, setTimeLeft] = useState(0)
	
	useEffect(() => {
		if (!endTime) return
		
		const updateTimer = () => {
			const now = Date.now()
			const remaining = Math.max(0, Math.ceil((endTime - now) / 1000))
			setTimeLeft(remaining)
			
			if (remaining <= 0) {
				onExpire?.()
			}
		}
		
		updateTimer()
		const interval = setInterval(updateTimer, 1000)
		
		return () => clearInterval(interval)
	}, [endTime, onExpire])
	
	if (!endTime || timeLeft <= 0) return null
	
	const minutes = Math.floor(timeLeft / 60)
	const seconds = timeLeft % 60
	const timeString = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
	
	let timerClass = 'timer'
	if (timeLeft <= 10) timerClass += ' danger'
	else if (timeLeft <= 30) timerClass += ' warning'
	
	return (
		<div className={timerClass}>
			<span className="timer-icon">⏰</span>
			{timeString}
		</div>
	)
}

function Chat({ messages, onSendMessage, userName }) {
	const [isOpen, setIsOpen] = useState(false)
	const [message, setMessage] = useState('')
	const messagesEndRef = useRef(null)
	
	const scrollToBottom = () => {
		messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
	}
	
	useEffect(() => {
		scrollToBottom()
	}, [messages])
	
	const handleSend = () => {
		if (message.trim()) {
			onSendMessage(message.trim())
			setMessage('')
		}
	}
	
	const handleKeyPress = (e) => {
		if (e.key === 'Enter') {
			handleSend()
		}
	}
	
	if (!isOpen) {
		return (
			<button className="chat-toggle" onClick={() => setIsOpen(true)}>
				💬
			</button>
		)
	}
	
	return (
		<div className="chat-container">
			<div className="chat-header">
				Chat
				<button className="chat-close" onClick={() => setIsOpen(false)}>×</button>
			</div>
			<div className="chat-messages">
				{messages.map((msg) => (
					<div key={msg.id} className={`chat-message ${msg.name === userName ? 'own' : ''}`}>
						<div className="chat-name">{msg.name}</div>
						<div className="chat-bubble">{msg.text}</div>
					</div>
				))}
				<div ref={messagesEndRef} />
			</div>
			<div className="chat-input">
				<input
					type="text"
					placeholder="Type a message..."
					value={message}
					onChange={(e) => setMessage(e.target.value)}
					onKeyPress={handleKeyPress}
				/>
				<button className="chat-send" onClick={handleSend}>
					➤
				</button>
			</div>
		</div>
	)
}

function ParticipantsPanel({ participants, onKick, isTeacher }) {
	return (
		<div className="panel">
			<div className="tabs">
				<span className="tab active">Participants</span>
			</div>
			<ul className="list">
				{participants.map((p) => (
					<li key={p} className="list-item">
						<span>{p}</span>
						{isTeacher && <button className="link" onClick={() => onKick(p)}>Kick out</button>}
					</li>
				))}
			</ul>
		</div>
	)
}

function Teacher() {
	const [participants, setParticipants] = useState([])
	const [question, setQuestion] = useState('')
	const [options, setOptions] = useState(['', ''])
	const [duration, setDuration] = useState(60)
	const [live, setLive] = useState(null)
	const [results, setResults] = useState(null)
	const [connected, setConnected] = useState(false)
	const [chatMessages, setChatMessages] = useState([])
	const [userName, setUserName] = useState('Teacher')
	const [history, setHistory] = useState([])
	const [notice, setNotice] = useState('')

	useEffect(() => {
		console.log("Teacher joining...")
		setConnected(socket.connected)
		
		socket.emit('role:join', { role: 'teacher' })
		socket.on('participants:update', (data) => {
			console.log("Participants update:", data)
			setParticipants(data)
		})
		socket.on('poll:tally', (payload) => {
			console.log("Poll tally:", payload)
			setLive(payload)
		})
		socket.on('poll:results', (payload) => {
			console.log("Poll results:", payload)
			setResults(payload)
			setLive(null)
			// Refresh history after each poll ends
			socket.emit('history:get')
		})
		socket.on('history:list', (list) => {
			setHistory(list)
		})
		socket.on('chat:message', (message) => {
			setChatMessages(prev => [...prev, message])
		})
		socket.on('connect', () => setConnected(true))
		socket.on('disconnect', () => setConnected(false))

		// Load initial history
		socket.emit('history:get')
		
		return () => {
			socket.off('participants:update')
			socket.off('poll:tally')
			socket.off('poll:results')
			socket.off('history:list')
			socket.off('chat:message')
			socket.off('connect')
			socket.off('disconnect')
		}
	}, [])

	const canAsk = useMemo(() => !live && !results, [live, results])

	// Listen to history list (server already emits on teacher join)
	useEffect(() => {
		function onHistoryList(list){
			setResults(null)
		}
		socket.on('history:list', onHistoryList)
		return ()=> socket.off('history:list', onHistoryList)
	}, [])

	function askQuestion() {
		const cleaned = options.map(o => o.trim()).filter(Boolean)
		if (!question.trim() || cleaned.length < 2) {
			setNotice('Please enter a question and at least two options.')
			setTimeout(()=> setNotice(''), 3000)
			return
		}
		socket.emit('teacher:ask', { question: question.trim(), options: cleaned, durationSec: duration })
		setResults(null)
		// Clear the form so it's ready for the next poll
		setQuestion('')
		setOptions(['', ''])
		// Show confirmation to teacher that poll was created
		setNotice('Poll created and sent to students!')
		setTimeout(()=> setNotice(''), 2500)
	}

	function onKick(name) {
		socket.emit('teacher:kick', name)
	}

	function sendMessage(text) {
		socket.emit('chat:message', { name: userName, text })
	}

	return (
		<div className="wrapper student">
		<div className="badge">Intervue Poll</div>
			<div style={{color: connected ? 'green' : 'red', fontSize: '12px', marginBottom: '10px'}}>
				{connected ? 'Connected' : 'Disconnected'}
			</div>
		<div className="info" style={{alignSelf:'flex-start'}}>
			Total participants: <b>{participants.length}</b>
		</div>
		{notice && (
			<div className="success" style={{alignSelf:'flex-start'}}>{notice}</div>
		)}
			<h2>Let's <b>Get Started</b></h2>
			<p className="sub">you'll have the ability to create and manage polls, ask questions, and monitor your students' responses in real-time.</p>
			<div className="grid">
				<div className="ask">
					<div className="row">
						<label style={{fontWeight: 'bold', fontSize: '16px'}}>Enter your question</label>
					<select value={duration} onChange={e=>setDuration(Number(e.target.value))}>
						<option value={120}>120 seconds</option>
						<option value={90}>90 seconds</option>
						<option value={60}>60 seconds</option>
						<option value={45}>45 seconds</option>
						<option value={30}>30 seconds</option>
						<option value={15}>15 seconds</option>
					</select>
					</div>
					<textarea value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Enter your question here..." maxLength={100} />
					<div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px'}}>
						<span style={{fontSize: '12px', color: 'var(--text-light)'}}>{question.length}/100</span>
					</div>
					<div className="options">
						<label style={{fontWeight: 'bold', fontSize: '16px', display: 'block', marginBottom: '12px'}}>Edit Options</label>
						{options.map((opt, i)=> (
							<div className="option" key={i}>
								<input value={opt} onChange={e=>{
									const arr=[...options]; arr[i]=e.target.value; setOptions(arr);
								}} placeholder={`Option ${i+1}`} />
							</div>
						))}
						<button className="link" onClick={()=> setOptions([...options,''])}>+ Add More option</button>
					</div>
					<div className="footer">
						<button className="primary" onClick={askQuestion} disabled={!canAsk}>Ask Question</button>
					</div>
					{canAsk ? null : (
						<div className="info">{live ? 'Poll is live. Students are answering…' : 'Poll finished. Ready for the next question.'}</div>
					)}
				</div>
				<div className="side">
					<ParticipantsPanel participants={participants} onKick={onKick} isTeacher />
				</div>
			</div>

			{live && (
				<div className="results">
					<h3>Question</h3>
					<div className="poll">
						<div className="title">
							{live.question.question}
							<Timer endTime={live.question.endAt} />
						</div>
						{live.question.options.map(opt => (
							<div key={opt.id} className="bar" style={{'--width': `${live.stats.percentages[opt.id]}%`}}>
								<span>{opt.text}</span>
								<b>{live.stats.percentages[opt.id]}%</b>
							</div>
						))}
					</div>
				</div>
			)}

			{results && (
				<div className="results">
					<h3>Question</h3>
					<div className="poll">
						<div className="title">{results.question.question}</div>
						{results.question.options.map(opt => (
							<div key={opt.id} className="bar" style={{'--width': `${results.stats.percentages[opt.id]}%`}}>
								<span>{opt.text}</span>
								<b>{results.stats.percentages[opt.id]}%</b>
							</div>
						))}
					</div>
					<p className="muted">Wait for the teacher to ask a new question.</p>
				</div>
			)}

			{/* History Panel */}
			{history && history.length > 0 && (
				<div className="results" style={{marginTop: '16px'}}>
					<h3>History</h3>
					<div className="poll" style={{boxShadow:'none'}}>
						{history.map((h) => (
							<div key={h.id} style={{padding:'12px 20px', borderBottom:'1px solid var(--border-light)'}}>
								<div style={{fontWeight:600, marginBottom:8}}>{h.question}</div>
								<div>
									{h.options.map((o) => (
										<div key={o.id} className="bar" style={{'--width': `${(h.stats?.percentages?.[o.id] ?? 0)}%`}}>
											<span>{o.text}</span>
											<b>{h.stats?.percentages?.[o.id] ?? 0}%</b>
										</div>
									))}
								</div>
							</div>
						))}
					</div>
				</div>
			)}

			<Chat messages={chatMessages} onSendMessage={sendMessage} userName={userName} />
		</div>
	)
}

function Student() {
	const [name, setName] = useState(localStorage.getItem('lp_name') || '')
	const [joined, setJoined] = useState(false)
	const [question, setQuestion] = useState(null)
	const [selected, setSelected] = useState(null)
	const [results, setResults] = useState(null)
	const [chatMessages, setChatMessages] = useState([])
	const [connected, setConnected] = useState(false)
	const [joining, setJoining] = useState(false)
	const [voteAck, setVoteAck] = useState("")

	// Prefill saved name (do NOT auto-join). Only run once on mount
	useEffect(() => {
		const savedName = localStorage.getItem('lp_name')
		if (savedName && savedName.trim()) {
			setName(savedName.trim())
		}
	}, [])

	// Set up socket event listeners and connection status (only run once on mount)
	useEffect(() => {
		setConnected(socket.connected)
		
		socket.on('poll:question', (q) => { setQuestion(q); setResults(null); setSelected(null) })
		socket.on('poll:partialResults', setResults)
		socket.on('poll:results', () => {
			// On student side, clear the poll after timeout instead of showing results
			setQuestion(null)
			setSelected(null)
			setResults(null)
		})
		socket.on('error:join', (err) => {
			if (err?.code === 'name_taken') {
				alert(err.message || 'Name is taken. Please choose another name.')
				setJoined(false)
			}
		})
		socket.on('system:kicked', () => { alert("You've been kicked out!"); })
		socket.on('system:joined', (data) => {
			console.log('Successfully joined as student:', data)
			if (data.role === 'student') {
				setJoined(true)
				setJoining(false)
			}
		})
		socket.on('chat:message', (message) => {
			setChatMessages(prev => [...prev, message])
		})
		socket.on('connect', () => setConnected(true))
		socket.on('disconnect', () => setConnected(false))
		socket.on('connect_error', (error) => {
			console.error('Connection error:', error)
			setConnected(false)
		})
		
		return () => {
			socket.off('poll:question')
			socket.off('poll:partialResults')
			socket.off('poll:results')
			socket.off('system:kicked')
			socket.off('system:joined')
			socket.off('chat:message')
			socket.off('connect')
			socket.off('disconnect')
			socket.off('connect_error')
		}
	}, [])

	function submit() {
		if (!question || selected == null) return
		socket.emit('student:answer', { optionId: selected })
		setVoteAck('Vote submitted successfully!')
		setTimeout(()=> setVoteAck(''), 3000)
	}

	function handleContinue() {
		if (name.trim() && connected) {
			const trimmedName = name.trim()
			localStorage.setItem('lp_name', trimmedName)
			console.log('Joining as student with name:', trimmedName)
			setJoining(true)
			socket.emit('role:join', { role: 'student', name: trimmedName })
			// We rely on 'system:joined' from server to set joined=true
		} else {
			console.log('Cannot join:', { name: name.trim(), connected })
		}
	}

	function sendMessage(text) {
		socket.emit('chat:message', { name: name.trim(), text })
	}

	if (!name.trim() || !joined) {
		return (
			<div className="wrapper landing">
		<div className="badge">Intervue Poll</div>
				<div style={{color: connected ? 'green' : 'red', fontSize: '12px', marginBottom: '10px'}}>
					{connected ? 'Connected' : 'Disconnected'}
				</div>
		{voteAck && <div className="success" style={{alignSelf:'center'}}>{voteAck}</div>}
				<h2>Let's <b>Get Started</b></h2>
				<p className="sub">If you're a student, you'll be able to <b>submit your answers</b>, participate in live polls, and see how your responses compare with your classmates</p>
				<input className="name" placeholder="Enter your Name" value={name} onChange={e=>setName(e.target.value)} />
				<div style={{display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '16px'}}>
					<button className="primary" onClick={handleContinue} disabled={!name.trim() || !connected || joining}>
						{joining ? 'Joining...' : 'Continue'}
					</button>
					{localStorage.getItem('lp_name') && (
						<button 
							className="link" 
							onClick={() => {
								localStorage.removeItem('lp_name')
								setName('')
								setJoined(false)
							}}
							style={{padding: '8px 16px', border: '1px solid var(--border)', borderRadius: '8px'}}
						>
							Clear Saved Name
						</button>
					)}
				</div>
			</div>
		)
	}

	return (
		<div className="wrapper">
			<div className="badge">Intervue Poll</div>
			<div style={{color: connected ? 'green' : 'red', fontSize: '12px', marginBottom: '10px'}}>
				{connected ? 'Connected' : 'Disconnected'}
			</div>
			<div className="center-content" style={{width:'100%'}}>
			{question ? (
				<div className="poll" style={{margin:'0 auto', width:'100%', maxWidth:'720px'}}>
					<div className="title">
						<span className="question-text">{question.question}</span>
						<Timer endTime={question.endAt} />
					</div>
					<div className="options">
						{question.options.map(o => (
							<label key={o.id} className={selected===o.id? 'opt selected':'opt'}>
								<input type="radio" name="opt" checked={selected===o.id} onChange={()=> setSelected(o.id)} />
								<span>{o.text}</span>
							</label>
						))}
					</div>
					<div style={{padding: '20px', textAlign: 'center'}}>
						<button className="primary" onClick={submit} disabled={selected === null}>Submit</button>
					</div>
				</div>
			) : (
				<div className="empty">Wait for the teacher to ask questions..</div>
			)}
			</div>

			{results && (
				<div className="results">
					<div className="poll">
						<div className="title"><span className="question-text">{results.question.question}</span></div>
						{results.question.options.map(opt => (
							<div key={opt.id} className="bar" style={{'--width': `${results.stats.percentages[opt.id]}%`}}>
								<span>{opt.text}</span>
								<b>{results.stats.percentages[opt.id]}%</b>
							</div>
						))}
					</div>
					<p className="muted">Wait for the teacher to ask a new question..</p>
				</div>
			)}

			<Chat messages={chatMessages} onSendMessage={sendMessage} userName={name.trim()} />
		</div>
	)
}

export default function App() {
	return (
		<BrowserRouter>
			<Routes>
				<Route path="/" element={<Landing />} />
				<Route path="/teacher" element={<Teacher />} />
				<Route path="/student" element={<Student />} />
			</Routes>
		</BrowserRouter>
	)
}
