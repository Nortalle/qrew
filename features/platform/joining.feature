Feature: Join a session
  As a newcomer, I want to join a session by exchanging QR codes with anyone
  already in it, so that I take part without a server, an account or an
  installation (G1, G2).

  Traces: US-03, IN-02, IN-03, IN-04, IN-05, IN-15, decision D-10.

  Background:
    Given Ana has created a session

  @SC-06
  Scenario: A participant starts the camera before showing the offer
    When Ana starts a QR handshake
    Then Ana's device shows the offer only once Ana's camera is running

  @SC-07
  Scenario Outline: A newcomer joins through a QR handshake
    Given Ana's device shows the offer with Ana's camera running
    And Ben has read the offer with <reader>
    When Ana's camera reads the answer shown by Ben's device
    Then Ana and Ben have a link
    And Ben is a participant of the session

    Examples:
      | reader                  |
      | his phone's camera app  |
      | Qrew's in-page scanner  |

  @SC-08
  Scenario: A newcomer joins through any participant with a single QR handshake
    Given Ana, Ben and Chloe are participants of the session
    And Ana is the leader
    When Dan joins the session through a QR handshake with Chloe
    Then Dan has a link with Ana, with Ben and with Chloe
    And Dan took part in no other QR handshake

  @SC-09
  Scenario: A participant relays messages when a link cannot be opened
    Given Ana and Ben are participants of the session
    And the network does not let Ben's and Chloe's devices reach each other
    When Chloe joins the session through a QR handshake with Ana
    Then Chloe is a participant of the session
    And Ana relays the messages between Ben and Chloe
    And Ana, Ben and Chloe show the same app state

  @SC-10
  Scenario: A link that does not open leads to an offer to swap roles
    Given Ben has read the offer shown by Ana's device
    And Ana's camera has read the answer shown by Ben's device
    When the link between Ana and Ben does not open
    Then Ana's and Ben's devices offer to swap roles

  @SC-11
  Scenario: Swapping roles makes the newcomer show a fresh offer
    Given the link between Ana and Ben did not open after a QR handshake with Ana's offer
    When Ben chooses to swap roles
    Then Ben's device shows a fresh offer for Ana to read only once Ben's camera is running

  @SC-12
  Scenario Outline: A newcomer is refused when the session is full
    Given the session's app accepts at most <limit> participants
    And the session has <limit> participants
    When Eva tries to join the session through a QR handshake with Ana
    Then Eva's device tells her that the session is full
    And Ana's device tells her that the newcomer could not join because the session is full
    And Eva is not a participant of the session

    Examples:
      | limit |
      | 2     |
      | 8     |

  @SC-13
  Scenario: A newcomer with an incompatible Qrew version is refused
    Given Ben's Qrew version is incompatible with Ana's
    When Ben tries to join the session through a QR handshake with Ana
    Then Ana's and Ben's devices tell them that their Qrew versions are incompatible
    And they say which device must update Qrew
    And Ben is not a participant of the session
