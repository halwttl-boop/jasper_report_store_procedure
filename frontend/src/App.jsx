import { useState, useEffect, useRef } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import './App.css';

export default function App() {
  const [messages, setMessages] = useState([]);
  const [sender, setSender] = useState('Presenter');
  const [input, setInput] = useState('');
  const [connected, setConnected] = useState(false);
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState([]);
  const [typingUser, setTypingUser] = useState('');
  const [onlineUsers, setOnlineUsers] = useState(1);
  const [theme, setTheme] = useState('light');

  const [activePoll, setActivePoll] = useState(null);
  const [votedOptionId, setVotedOptionId] = useState(null);
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');

  const clientRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const cycleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : theme === 'dark' ? 'ocean' : 'light';
    setTheme(nextTheme);

    if (connected && clientRef.current) {
      clientRef.current.publish({
        destination: '/app/theme',
        body: JSON.stringify({
          theme: nextTheme,
          sender: sender.trim() || 'Anonymous',
        }),
      });
    }
  };
  useEffect(() => {
    const client = new Client({
      webSocketFactory: () => new SockJS('http://localhost:8080/ws'),
      onConnect: () => {
        setConnected(true);

        client.subscribe('/topic/messages', (frame) => {
          setMessages((prev) => [...prev, JSON.parse(frame.body)]);
        });

        client.subscribe('/topic/delete', (frame) => {
          const { id } = JSON.parse(frame.body);
          setMessages((prev) => prev.filter((msg) => msg.id !== id));
        });

        client.subscribe('/topic/reactions', (frame) => {
          const { emoji } = JSON.parse(frame.body);
          const id = Date.now() + Math.random();
          setFloatingEmojis((prev) => [...prev, { id, emoji }]);
          setTimeout(() => {
            setFloatingEmojis((prev) => prev.filter((item) => item.id !== id));
          }, 1800);
        });

        client.subscribe('/topic/typing', (frame) => {
          const data = JSON.parse(frame.body);
          setTypingUser(data.isTyping ? data.sender : '');
        });

        client.subscribe('/topic/users', (frame) => {
          setOnlineUsers(JSON.parse(frame.body));
        });

        client.subscribe('/topic/theme', (frame) => {
          const data = JSON.parse(frame.body);
          if (data.theme) {
            setTheme(data.theme);
          }
        });

        client.subscribe('/topic/poll', (frame) => {
          const rows = JSON.parse(frame.body);
          if (!rows || rows.length === 0) {
            setActivePoll(null);
            setVotedOptionId(null);
          } else {
            const newPollId = rows[0].poll_id;
            setActivePoll((prev) => {
              if (!prev || prev.id !== newPollId) {
                setVotedOptionId(null);
              }
              return {
                id: newPollId,
                question: rows[0].question,
                createdBy: rows[0].created_by,
                options: rows.map((r) => ({
                  id: r.option_id,
                  text: r.option_text,
                  votes: Number(r.vote_count || 0),
                })),
              };
            });
          }
        });

        client.publish({ destination: '/app/sync', body: '{}' });
        client.publish({
          destination: '/app/poll/vote',
          body: JSON.stringify({ optionId: 0, voter: '' }),
        });
      },
      onDisconnect: () => setConnected(false),
    });

    client.activate();
    clientRef.current = client;
    return () => client.deactivate();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);
  const sendPayload = (rawContent) => {
    if (!connected || !rawContent.trim()) return;
    clientRef.current.publish({
      destination: '/app/send',
      body: JSON.stringify({
        sender: sender.trim() || 'Anonymous',
        content: rawContent.trim(),
      }),
    });
  };

  const handleLoadHistory = async () => {
    try {
      const response = await fetch('http://localhost:8080/api/history');
      const history = await response.json();
      setMessages(history);
    } catch (err) {
      console.error('Failed to load history:', err);
    }
  };

  const handleDeleteMessage = (id) => {
    if (!connected || !id) return;
    clientRef.current.publish({
      destination: '/app/delete',
      body: JSON.stringify({ id, sender: sender.trim() || 'Anonymous' }),
    });
  };

  const handleCreatePoll = (e) => {
    e.preventDefault();
    if (!connected || !pollQuestion.trim() || !opt1.trim() || !opt2.trim()) return;

    clientRef.current.publish({
      destination: '/app/poll/create',
      body: JSON.stringify({
        question: pollQuestion.trim(),
        createdBy: sender.trim() || 'Anonymous',
        opt1: opt1.trim(),
        opt2: opt2.trim(),
        opt3: opt3.trim(),
      }),
    });

    setPollQuestion('');
    setOpt1('');
    setOpt2('');
    setOpt3('');
    setShowPollForm(false);
  };

  const handleVotePoll = (optionId) => {
    if (!connected) return;
    setVotedOptionId(optionId);
    clientRef.current.publish({
      destination: '/app/poll/vote',
      body: JSON.stringify({
        optionId,
        voter: sender.trim() || 'Anonymous',
      }),
    });
  };

  const handleDeletePoll = () => {
    if (!connected || !activePoll) return;
    clientRef.current.publish({
      destination: '/app/poll/delete',
      body: JSON.stringify({
        pollId: activePoll.id,
        sender: sender.trim() || 'Anonymous',
      }),
    });
  };

  const handleReaction = (emoji) => {
    if (!connected) return;
    clientRef.current.publish({
      destination: '/app/react',
      body: JSON.stringify({ sender: sender.trim() || 'Anonymous', emoji }),
    });
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    if (!connected) return;

    const currentName = sender.trim() || 'Anonymous';
    clientRef.current.publish({
      destination: '/app/typing',
      body: JSON.stringify({ sender: currentName, isTyping: true }),
    });

    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      clientRef.current.publish({
        destination: '/app/typing',
        body: JSON.stringify({ sender: currentName, isTyping: false }),
      });
    }, 1200);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    const payload = isAnnouncement ? `/announce ${input.trim()}` : input.trim();
    sendPayload(payload);
    setInput('');
    setIsAnnouncement(false);

    if (connected) {
      clientRef.current.publish({
        destination: '/app/typing',
        body: JSON.stringify({ sender: sender.trim() || 'Anonymous', isTyping: false }),
      });
    }
  };

  const currentUserName = sender.trim() || 'Anonymous';
  const totalPollVotes = activePoll
    ? activePoll.options.reduce((sum, opt) => sum + opt.votes, 0)
    : 0;
  return (
    <div className="page" data-theme={theme}>
      <div className="card">
        <div className="floating-container">
          {floatingEmojis.map((item) => (
            <span key={item.id} className="floating-emoji">
              {item.emoji}
            </span>
          ))}
        </div>

        <div className="header">
          <div>
            <h2 className="title">⚡ Live Interactive Session</h2>
            <span className="subtitle">Real-Time WebSocket Demo</span>
          </div>
          <div className="header-badges">
            {connected && (
              <div className="user-count-badge">
                👥 {onlineUsers} {onlineUsers === 1 ? 'User' : 'Users'} Online
              </div>
            )}
            <div className={`status-badge ${connected ? 'live' : 'offline'}`}>
              <span
                className="status-dot"
                style={{ backgroundColor: connected ? '#22c55e' : '#ef4444' }}
              />
              {connected ? 'Connected' : 'Disconnected'}
            </div>
          </div>
        </div>

        <div className="toolbar">
          <div className="user-group">
            <span className="avatar">{(currentUserName[0] || '?').toUpperCase()}</span>
            <div>
              <label className="label">Display Name</label>
              <input
                type="text"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                placeholder="Enter your name (e.g., Presenter)"
                className="name-input"
              />
            </div>
          </div>

          <div className="action-group">
            <button
              type="button"
              onClick={cycleTheme}
              className="btn-secondary"
              title="Switch UI Theme across all connected users"
            >
              {theme === 'light' ? '☀️ Light' : theme === 'dark' ? '🌙 Dark' : '🌊 Ocean'}
            </button>
            <button
              type="button"
              onClick={() => setShowPollForm(!showPollForm)}
              disabled={!connected}
              className="btn-secondary"
            >
              🗳️ {showPollForm ? 'Close Form' : 'New Poll'}
            </button>
            <button
              type="button"
              onClick={handleLoadHistory}
              disabled={!connected}
              className="btn-secondary"
              title="Load last 15 messages from MySQL Stored Procedure"
            >
              📜 History
            </button>
            <button
              type="button"
              onClick={() => sendPayload('/stats')}
              disabled={!connected}
              className="btn-secondary"
            >
              📊 DB Stats
            </button>

            <a
              href="http://localhost:8080/api/report/pdf"
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
              title="Download JasperReport PDF from MySQL Stored Procedure"
            >
              📄 Export PDF
            </a>


            <button
              type="button"
              onClick={() => setMessages([])}
              disabled={messages.length === 0}
              className="btn-ghost"
            >
              🗑️ Clear
            </button>
          </div>
        </div>

        {showPollForm && (
          <form onSubmit={handleCreatePoll} className="poll-creator">
            <div className="poll-creator-title">🗳️ Launch a Live Audience Poll</div>
            <input
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask a question (e.g., WebSockets vs REST API?)"
              className="poll-creator-input"
              required
            />
            <div className="poll-creator-row">
              <input
                type="text"
                value={opt1}
                onChange={(e) => setOpt1(e.target.value)}
                placeholder="Option 1 (Required)"
                className="poll-creator-input"
                required
              />
              <input
                type="text"
                value={opt2}
                onChange={(e) => setOpt2(e.target.value)}
                placeholder="Option 2 (Required)"
                className="poll-creator-input"
                required
              />
              <input
                type="text"
                value={opt3}
                onChange={(e) => setOpt3(e.target.value)}
                placeholder="Option 3 (Optional)"
                className="poll-creator-input"
              />
            </div>
            <div className="poll-creator-actions">
              <button type="button" onClick={() => setShowPollForm(false)} className="btn-ghost">
                Cancel
              </button>
              <button type="submit" className="btn-send">
                Launch Poll
              </button>
            </div>
          </form>
        )}

        {activePoll && (
          <div className="poll-card">
            <div className="poll-header">
              <span className="poll-title">🗳️ {activePoll.question}</span>
              <div className="poll-meta">
                <span>
                  {totalPollVotes} votes • By {activePoll.createdBy}
                </span>
                {activePoll.createdBy === currentUserName && (
                  <button type="button" onClick={handleDeletePoll} className="delete-poll-btn">
                    🗑️ Delete Poll
                  </button>
                )}
              </div>
            </div>
            <div className="poll-options">
              {activePoll.options.map((opt) => {
                const pct = totalPollVotes > 0 ? Math.round((opt.votes / totalPollVotes) * 100) : 0;
                const isSelected = votedOptionId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!connected}
                    onClick={() => handleVotePoll(opt.id)}
                    className={`poll-btn ${isSelected ? 'selected' : ''}`}
                  >
                    <div className="poll-fill" style={{ width: `${pct}%` }} />
                    <span>
                      {opt.text} {isSelected ? '✓' : ''}
                    </span>
                    <span>
                      {opt.votes} ({pct}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="feed" style={{ height: activePoll || showPollForm ? '280px' : '380px' }}>
          {messages.length === 0 && (
            <div className="empty-state">
              <div className="empty-icon">💬</div>
              <h4 className="empty-title">No messages yet</h4>
              <p className="empty-text">
                Click <strong>🗳️ New Poll</strong> to launch a live vote, <strong>📜 History</strong> to restore past messages, or <strong>👏 Applaud</strong>.
              </p>
            </div>
          )}

          {messages.map((msg, i) => {
            if (msg.type === 'SYSTEM') {
              return (
                <div key={i} className="system-pill">
                  <span className="system-tag">DATABASE</span>
                  <span>{msg.content.replace('📊 ', '')}</span>
                </div>
              );
            }

            const isMe = msg.sender === currentUserName;

            if (msg.type === 'ANNOUNCE') {
              return (
                <div key={msg.id || i} className="announce-card">
                  <div className="announce-top">
                    <span>📢 PRIORITY ANNOUNCEMENT</span>
                    <div>
                      <span>{msg.timestamp}</span>
                      {isMe && msg.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="delete-msg-btn"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="announce-body">{msg.content}</div>
                  <div className="announce-footer">Posted by {msg.sender}</div>
                </div>
              );
            }

            return (
              <div key={msg.id || i} className={`msg-row ${isMe ? 'me' : 'other'}`}>
                <div className={`bubble ${isMe ? 'me' : 'other'}`}>
                  <div className="meta">
                    <span>{isMe ? 'You' : msg.sender}</span>
                    <div>
                      <span>{msg.timestamp}</span>
                      {isMe && msg.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="delete-msg-btn"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="msg-text">{msg.content}</div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <div className="reaction-bar">
          <div className="reaction-buttons">
            <button type="button" onClick={() => handleReaction('👏')} disabled={!connected} className="react-btn">
              👏 Applaud
            </button>
            <button type="button" onClick={() => handleReaction('👍')} disabled={!connected} className="react-btn">
              👍
            </button>
            <button type="button" onClick={() => handleReaction('❤️')} disabled={!connected} className="react-btn">
              ❤️
            </button>
            <button type="button" onClick={() => handleReaction('🎉')} disabled={!connected} className="react-btn">
              🎉
            </button>
          </div>

          <div className="typing-text">
            {typingUser && typingUser !== currentUserName ? `${typingUser} is typing...` : ''}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="composer">
          <button
            type="button"
            onClick={() => setIsAnnouncement(!isAnnouncement)}
            className={`mode-toggle ${isAnnouncement ? 'active' : ''}`}
          >
            {isAnnouncement ? '📢 Announcement: ON' : '💬 Normal Chat'}
          </button>

          <input
            type="text"
            value={input}
            onChange={handleInputChange}
            disabled={!connected}
            placeholder={
              !connected
                ? 'Waiting for Spring Boot server connection...'
                : isAnnouncement
                ? 'Write an important announcement to broadcast to everyone...'
                : `Message live room as ${currentUserName}...`
            }
            className={`chat-input ${isAnnouncement ? 'announce-mode' : ''}`}
          />

          <button
            type="submit"
            disabled={!connected || !input.trim()}
            className={`btn-send ${isAnnouncement ? 'announce-mode' : ''}`}
          >
            {isAnnouncement ? 'Broadcast' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  );
}
