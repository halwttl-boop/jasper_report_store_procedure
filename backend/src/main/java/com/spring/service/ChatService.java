package com.spring.service;

import com.spring.config.WebSocketEventListener;
import com.spring.dto.ChatMessage;
import com.spring.repository.ChatRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.sf.jasperreports.engine.JasperCompileManager;
import net.sf.jasperreports.engine.JasperExportManager;
import net.sf.jasperreports.engine.JasperFillManager;
import net.sf.jasperreports.engine.JasperPrint;
import net.sf.jasperreports.engine.JasperReport;
import net.sf.jasperreports.engine.data.JRBeanCollectionDataSource;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class ChatService {

    private final ChatRepository chatRepository;
    private final JdbcTemplate jdbcTemplate;
    private final WebSocketEventListener eventListener;

    public ChatMessage processMessage(ChatMessage message) {
        String time = LocalTime.now().format(DateTimeFormatter.ofPattern("hh:mm a"));
        message.setTimestamp(time);
        String text = message.getContent().trim();

        if (text.equalsIgnoreCase("/stats")) {
            log.info("Stored Procedure called: GetMessageCount");
            Integer total = chatRepository.getMessageCount();
            message.setType("SYSTEM");
            message.setSender("MySQL Stored Procedure");
            message.setContent("📊 Total messages saved in database: " + total);
            return message;
        }

        if (text.toLowerCase().startsWith("/announce ")) {
            String cleanText = text.substring(10).trim();
            message.setType("ANNOUNCE");
            message.setContent(cleanText);
            Long id = chatRepository.saveMessage(message.getSender(), cleanText, "ANNOUNCE", time);
            message.setId(id);
            log.info("Announcement saved via SaveMessage SP with ID: {}", id);
            return message;
        }

        message.setType("CHAT");
        Long id = chatRepository.saveMessage(message.getSender(), text, "CHAT", time);
        message.setId(id);
        log.info("Chat message saved via SaveMessage SP with ID: {}", id);
        return message;
    }

    public void deleteMessage(Long id, String sender) {
        log.info("Deleting message ID {} requested by {}", id, sender);
        chatRepository.deleteMessage(id, sender);
    }

    public List<Map<String, Object>> getMessageHistory() {
        log.info("Fetching recent messages via GetRecentMessages SP");
        return jdbcTemplate.queryForList("CALL GetRecentMessages()");
    }

    public List<Map<String, Object>> createPoll(Map<String, String> payload) {
        log.info("Creating new poll by {}", payload.get("createdBy"));
        return jdbcTemplate.queryForList(
                "CALL CreatePoll(?, ?, ?, ?, ?)",
                payload.get("question"),
                payload.get("createdBy"),
                payload.get("opt1"),
                payload.get("opt2"),
                payload.getOrDefault("opt3", "")
        );
    }

    public List<Map<String, Object>> votePoll(Long optionId, String voter) {
        if (optionId > 0) {
            log.info("Vote cast by {} on option ID {}", voter, optionId);
        }
        return jdbcTemplate.queryForList("CALL CastPollVote(?, ?)", optionId, voter);
    }

    public List<Map<String, Object>> deletePoll(Long pollId, String sender) {
        log.info("Deleting poll ID {} requested by {}", pollId, sender);
        return jdbcTemplate.queryForList("CALL DeletePoll(?, ?)", pollId, sender);
    }

    public int getActiveUserCount() {
        return eventListener.getCurrentCount();
    }
    
    public byte[] generateChatPdfReport() throws Exception {
        log.info("Generating JasperReport PDF via GetChatReport SP");
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("CALL GetChatReport()");

        java.io.InputStream reportStream = getClass().getResourceAsStream("/reports/chat_report.jrxml");
      JasperReport jasperReport =
               JasperCompileManager.compileReport(reportStream);

       JRBeanCollectionDataSource dataSource =
                new JRBeanCollectionDataSource(rows);

        JasperPrint jasperPrint =
               JasperFillManager.fillReport(jasperReport, new java.util.HashMap<>(), dataSource);

        return JasperExportManager.exportReportToPdf(jasperPrint);
    }

    
}
