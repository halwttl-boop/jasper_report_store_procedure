package com.spring.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.util.concurrent.atomic.AtomicInteger;

@Component
public class WebSocketEventListener {

    private final AtomicInteger activeUsers = new AtomicInteger(0);

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    @EventListener
    public void handleSessionConnected(SessionConnectedEvent event) {
        int count = activeUsers.incrementAndGet();
        messagingTemplate.convertAndSend("/topic/users", count);
    }

    @EventListener
    public void handleSessionDisconnect(SessionDisconnectEvent event) {
        int count = Math.max(0, activeUsers.decrementAndGet());
        messagingTemplate.convertAndSend("/topic/users", count);
    }

    public int getCurrentCount() {
        return activeUsers.get();
    }
}
