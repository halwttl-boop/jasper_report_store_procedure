package com.spring.repository;

import com.spring.entity.ChatMessageEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.query.Procedure;
import org.springframework.data.repository.query.Param;

public interface ChatRepository extends JpaRepository<ChatMessageEntity, Long> {

    @Procedure(procedureName = "SaveMessage")
    Long saveMessage(
            @Param("p_sender") String sender,
            @Param("p_content") String content,
            @Param("p_type") String type,
            @Param("p_timestamp") String timestamp
    );

    @Procedure(procedureName = "DeleteMessage")
    void deleteMessage(
            @Param("p_id") Long id,
            @Param("p_sender") String sender
    );

    @Procedure(procedureName = "GetMessageCount")
    Integer getMessageCount();
}
